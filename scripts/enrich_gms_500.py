#!/usr/bin/env python3
"""Enrichit les 500 leads GMS (job 097ed558) contre enrichment_contacts via l'endpoint
/v2/leads/enrich-phone. À lancer APRÈS rebuild+restart de neuro-api."""
import json, subprocess, urllib.request

JOB = "097ed558-7515-4b13-9f8a-831ee02404b1"
DB = "postgresql://postgres:provider2024@localhost:5432/neuro_db"
API = "http://localhost:3000/v2/leads/enrich-phone"
KEY = "ra_allax_dev_change_me_in_prod_via_dashboard_keys"

def q(sql):
    return subprocess.run(["psql", DB, "-tAc", sql], capture_output=True, text=True).stdout

rows = q(
    "select id||E'\\t'||coalesce(data->'company'->>'name','')||E'\\t'||"
    "coalesce(data->>'address','')||E'\\t'||coalesce(data#>>'{contacts,0,name}','') "
    f"from leads where leads_job_id='{JOB}'::uuid"
).splitlines()

matched = 0
for line in rows:
    parts = line.split("\t")
    if len(parts) < 3:
        continue
    lid, comp, addr = parts[0], parts[1], parts[2]
    name = parts[3] if len(parts) > 3 else ""
    body = json.dumps({"name": name or comp, "address": addr, "company": comp}).encode()
    req = urllib.request.Request(API, data=body,
                                 headers={"X-API-Key": KEY, "Content-Type": "application/json"})
    try:
        res = json.load(urllib.request.urlopen(req, timeout=60))
    except Exception:
        continue
    phones = res.get("phones") or []
    contacts = res.get("contacts") or []
    if not phones and not contacts:
        continue
    matched += 1
    patch = {}
    if phones:
        patch["phones"] = phones
    if contacts:
        # contacts (base locale) -> data.contacts au format décideur attendu par le front
        patch["contacts"] = [{
            "name": " ".join(x for x in [c.get("prenom"), c.get("nom")] if x) or (c.get("societe") or ""),
            "role": c.get("fonction") or "Contact",
            "email": c.get("email"),
            "phone": (c.get("phones") or [{}])[0].get("number"),
            "is_decision_maker": True,
            "source_url": c.get("source_file"),
        } for c in contacts]
    pj = json.dumps(patch, ensure_ascii=False).replace("$", "")
    subprocess.run(["psql", DB, "-c",
                    f"UPDATE leads SET data = data || $p${pj}$p$::jsonb WHERE id='{lid}'"], check=False)

print(f"leads enrichis (≥1 numéro/contact depuis base locale): {matched}/{len(rows)}")
