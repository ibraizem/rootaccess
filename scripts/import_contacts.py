#!/usr/bin/env python3
"""ETL : ANCIENS DOCS/*.xlsx -> table enrichment_contacts (neuro_db). Re-lançable."""
import sys, os, glob, json, re, unicodedata, subprocess, io, csv
import openpyxl
from contacts_mappings import FILES, NOUVELLE_RECHERCHE

DOCS = "/home/devlink/ANCIENS DOCS"
DB = "postgresql://postgres:provider2024@localhost:5432/neuro_db"

def fix_mojibake(s):
    if s is None: return None
    s = str(s)
    try:  # latin-1 mal décodé en utf-8 → re-encode
        fixed = s.encode("latin-1").decode("utf-8")
        if fixed.count("Ã")+fixed.count("ï¿½") < s.count("Ã")+s.count("ï¿½"):
            s = fixed
    except (UnicodeEncodeError, UnicodeDecodeError):
        pass
    return s.replace("ï¿½", "").strip()

def norm_text(s):
    s = fix_mojibake(s)
    return (s or "").strip()

def deacc(s):
    return ''.join(c for c in unicodedata.normalize('NFD', s or '') if unicodedata.category(c) != 'Mn')

def norm_key(s):  # pour *_norm (société/ville/nom) : lower+deacc+compact alnum
    s = deacc(norm_text(s)).lower()
    return ' '.join(re.sub(r'[^a-z0-9 ]', ' ', s).split())

def norm_phone(p):
    if p is None: return None
    digits = re.sub(r'[^0-9+]', '', str(p))
    if not digits: return None
    if digits.startswith('+'): return digits
    if digits.startswith('0033'): return '+33' + digits[4:]
    if len(digits) == 9 and digits[0] != '0':  # mobile/fixe sans 0 initial
        return '0' + digits
    return digits

def cell(row, hdr_idx, key):
    """row=tuple ; key=nom colonne (header) ou int (positionnel)."""
    if isinstance(key, int):
        return row[key] if key < len(row) else None
    i = hdr_idx.get(key)
    return row[i] if (i is not None and i < len(row)) else None

def ingest(fname, conf):
    path = os.path.join(DOCS, fname)
    if not os.path.exists(path):
        print(f"  SKIP {fname}: absent"); return 0
    try:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except Exception as e:
        print(f"  SKIP {fname}: illisible ({e})"); return 0
    ws = wb[conf["sheet"]] if conf.get("sheet") in wb.sheetnames else wb.active
    rows = ws.iter_rows(values_only=True)
    hdr_idx = {}
    if conf.get("header", True):
        hdr = next(rows, None) or []
        hdr_idx = {fix_mojibake(h): i for i, h in enumerate(hdr) if h is not None}
    out = []
    for row in rows:
        if row is None or all(c is None or str(c).strip() == "" for c in row):
            continue
        rec = {"source_file": fname, "kind": conf["kind"]}
        for field, key in conf["map"].items():
            rec[field] = norm_text(cell(row, hdr_idx, key))
        # Nom complet "Nom & prénom"/"Représentant" -> split prénom (1er token) + nom (reste).
        if conf.get("split_name") and rec.get("nom") and not rec.get("prenom"):
            parts = rec["nom"].split()
            if len(parts) >= 2:
                rec["prenom"] = parts[0]
                rec["nom"] = " ".join(parts[1:])
        for f in ("tel_standard", "tel_direct", "mobile", "tel_fixe"):
            rec[f] = norm_phone(rec.get(f))
        for f in ("siren", "siret"):
            v = re.sub(r'[^0-9]', '', str(rec.get(f) or ''))  # texte, jamais float
            rec[f] = v or None
        rec["nom_norm"] = norm_key(rec.get("nom")) or None
        rec["prenom_norm"] = norm_key(rec.get("prenom")) or None
        rec["societe_norm"] = norm_key(rec.get("societe")) or None
        rec["ville_norm"] = norm_key(rec.get("ville")) or None
        extra = {}
        for k in conf.get("extra", []):
            v = norm_text(cell(row, hdr_idx, k))
            if v: extra[k] = v
        rec["extra"] = json.dumps(extra, ensure_ascii=False) if extra else None
        out.append(rec)
    wb.close()
    if not _copy_into_db(fname, out):
        print(f"  FAIL {fname}: COPY échoué, 0 ligne insérée")
        return 0
    print(f"  OK {fname}: {len(out)} lignes")
    return len(out)

COLS = ["source_file","kind","civilite","nom","prenom","nom_norm","prenom_norm","societe",
        "societe_norm","fonction","siren","siret","tel_standard","tel_direct","mobile",
        "tel_fixe","email","adresse","code_postal","ville","ville_norm","dep","naf","extra"]

def _copy_into_db(fname, records):
    # purge l'éventuel ancien import de ce fichier (idempotence), puis COPY.
    # dollar-quoting $f$...$f$ pour échapper proprement le nom de fichier (apostrophes/espaces).
    del_sql = f"DELETE FROM enrichment_contacts WHERE source_file = $f${fname}$f$"
    subprocess.run(["psql", DB, "-c", del_sql], check=True)
    if not records:
        return True
    buf = io.StringIO()
    # Pas d'escapechar : quote-doubling pur, sémantique identique à Postgres FORMAT csv.
    # (un escapechar='\\' casse les valeurs JSON contenant des backslashes, ex. champ extra.)
    w = csv.writer(buf, delimiter='\t', quoting=csv.QUOTE_MINIMAL)
    for r in records:
        w.writerow(['' if r.get(c) is None else str(r.get(c)).replace('\t', ' ').replace('\n', ' ').replace('\r', ' ') for c in COLS])
    buf.seek(0)
    cols = ",".join(COLS)
    p = subprocess.run(["psql", DB, "-c", f"COPY enrichment_contacts ({cols}) FROM STDIN WITH (FORMAT csv, DELIMITER E'\\t')"],
                       input=buf.read(), text=True, capture_output=True)
    if p.returncode != 0:
        print("  COPY ERR:", p.stderr[:300])
        return False
    return True

# ── Auto-mapping générique : avale tout .xlsx non listé (présent ou futur) ──
KW = [
    ("email", ["mail", "courriel"]),
    ("mobile", ["mobile", "portable", "gsm"]),
    ("tel_direct", ["ligne directe", "ligne dir", "direct"]),
    ("tel_fixe", ["fixe", "domicile"]),
    ("tel_standard", ["standard", "telephone", "numero", "phone", "tel"]),
    ("prenom", ["prenom"]),
    ("societe", ["raison sociale", "societe", "entreprise", "denomination", "company", "enseigne"]),
    ("siret", ["siret"]),
    ("siren", ["siren"]),
    ("fonction", ["fonction", "titre", "poste", "qualite"]),
    ("civilite", ["civilite", "genre", "civ"]),
    ("code_postal", ["code postal", "codepostal", "code_postal", "cp"]),
    ("ville", ["ville", "commune", "localite"]),
    ("dep", ["departement", "dep"]),
    ("naf", ["naf", "ape"]),
    ("adresse", ["adresse", "rue", "voie"]),
    ("nom", ["nom"]),
]

def map_field(h):
    n = norm_key(h)
    if not n:
        return (None, False)
    if ("nom" in n and "prenom" in n) or n in ("representant", "responsable", "responsabl", "contact"):
        return ("nom", True)  # nom complet -> split
    for field, kws in KW:
        if any(k in n for k in kws):
            return (field, False)
    return (None, False)

def auto_conf(path):
    try:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
    except Exception:
        return None
    ws = wb.active
    title = ws.title
    hdr = next(ws.iter_rows(min_row=1, max_row=1, values_only=True), None) or []
    headers = [fix_mojibake(h) for h in hdr if h is not None]
    wb.close()
    if not headers:
        return None
    low = " ".join(norm_key(h) for h in headers)
    if any(k in low for k in ["facture", "montant ht", "montant ttc", "tva"]):
        return None  # factures, pas des contacts
    m, extra, split = {}, [], False
    for h in headers:
        f, sp = map_field(h)
        if f and f not in m:
            m[f] = h
            if sp:
                split = True
        else:
            extra.append(h)
    has_contact = ("email" in m) or any(k in m for k in ("mobile", "tel_standard", "tel_direct", "tel_fixe")) \
        or ("nom" in m and "adresse" in m)
    if not has_contact:
        return None
    kind = "b2b" if any(k in m for k in ("societe", "siret", "siren", "fonction")) else "b2c"
    return {"kind": kind, "header": True, "map": m, "extra": extra, "split_name": split, "sheet": title}

def main():
    total = 0
    for fname, conf in FILES.items():
        total += ingest(fname, conf)
    nr = glob.glob(os.path.join(DOCS, "2025-06-19 - Nouvelle Recherche*.xlsx"))
    for path in nr:
        total += ingest(os.path.basename(path), NOUVELLE_RECHERCHE)
    # Passage générique sur tout autre .xlsx du dossier (auto-détection des colonnes).
    done = set(FILES.keys()) | {os.path.basename(p) for p in nr}
    for path in sorted(glob.glob(os.path.join(DOCS, "*.xlsx"))):
        fname = os.path.basename(path)
        if fname in done:
            continue
        conf = auto_conf(path)
        if conf is None:
            print(f"  SKIP {fname}: pas de signal contact (ou facture)")
            continue
        print(f"  AUTO {fname}: map={list(conf['map'].keys())}")
        total += ingest(fname, conf)
    print(f"TOTAL inséré: {total}")

if __name__ == "__main__":
    main()
