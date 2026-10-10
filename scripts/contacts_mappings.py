# Mapping par fichier : champ_normalisé -> nom de colonne source (après réparation mojibake),
# OU index positionnel (int) pour les fichiers SANS en-tête.
# kind: 'b2b'|'b2c'. headerless: True => clés = index colonne (0-based).
#
# NOTE mojibake : fix_mojibake() supprime la séquence littérale "ï¿½" (3 chars U+00EF U+00BF U+00BD)
# présente dans les en-têtes de "10024k proprios mobile.xlsx". Donc "Civilitï¿½" -> "Civilit",
# "Prï¿½nom" -> "Prnom", "Tï¿½l. Domicile" -> "Tl. Domicile", "Tï¿½l. Mobile" -> "Tl. Mobile".
# Les mappings ci-dessous utilisent les noms APRÈS réparation (vérifiés via openpyxl).
FILES = {
  "33 mobile.xlsx": {"kind":"b2c","header":True,"map":{
     "civilite":"genre","nom":"nom","prenom":"prenom","adresse":"adresse",
     "ville":"ville","code_postal":"code_postal","mobile":"mobile"}},
  # En-têtes mojibake : fix_mojibake() décode ef bf bd -> un seul U+FFFD ('�'),
  # donc "Civilité" devient "Civilit�", "Prénom" -> "Pr�nom",
  # "Tél. Domicile" -> "T�l. Domicile", "Tél. Mobile" -> "T�l. Mobile" (vérifié sur le fichier réel).
  "10024k proprios mobile.xlsx": {"kind":"b2c","header":True,"map":{
     "civilite":"Civilit�","nom":"Nom","prenom":"Pr�nom","code_postal":"CP client",
     "dep":"dep","ville":"Ville client","tel_fixe":"T�l. Domicile","mobile":"T�l. Mobile","email":"Email"},
     "extra":["Travaux type logement","Travaux CP","Travaux Ville"]},
  "fichier iso.xlsx": {"kind":"b2c","header":True,"map":{
     "nom":"nom","prenom":"prenom","adresse":"rue","code_postal":"cp","ville":"ville",
     "tel_fixe":"tel-fixe","mobile":"tel-portable","email":"mail"},
     "extra":["proprietaire","Chauffage","Num fiscal","Revenu de reference"]},
  "bdd.xlsx": {"kind":"b2b","sheet":"Télécom","header":True,"map":{
     "prenom":"Prénom","nom":"Nom","societe":"Société","fonction":"Fonction","email":"Email",
     "tel_standard":"Standard","tel_direct":"Ligne directe","mobile":"Portable"},
     "extra":["Commentaire","Statut"]},
  "BDD Téléco.xlsx": {"kind":"b2b","sheet":"Source 1","header":True,"map":{
     "societe":"Raison sociale","siret":"Siret","code_postal":"code_postal","adresse":"Rue",
     "ville":"Ville","dep":"Département","civilite":"Civilité","nom":"Nom","prenom":"Prénom",
     "tel_standard":"standard","tel_direct":"Ligne Directe","mobile":"Mobile","email":"Email","fonction":"Fonction"},
     "extra":["Client","Origine Prospect","Commentaire agent"]},
  "base b2b courtier.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"nom","adresse":"adresse2","code_postal":"codepostal","ville":"ville",
     "tel_standard":"tel1","naf":"naf","siret":"siret","nom":"responsabl"},
     "extra":["activite","activite1","activite2","activite3","activite4"]},
  # SANS en-tête (positionnel, 14 colonnes vérifiées sur 2 lignes réelles) :
  # 0=MES 1=siret 2=? 3=NRES 4=societe 5=(vide) 6=num_voie 7=rue 8=cp 9=ville 10=FR 11=(vide) 12=nom 13=tel
  "base b2b courtage.xlsx": {"kind":"b2b","header":False,"map":{
     "siret":1,"societe":4,"adresse":7,"code_postal":8,"ville":9,"nom":12,"tel_standard":13}},
  "Dep PRO 2 Juillet.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison Sociale","adresse":"ADRESSE","code_postal":"CP","ville":"VILLE",
     "civilite":"Civilité","nom":"Nom","prenom":"Prénom","tel_standard":"Téléphone","naf":"Code NAF"},
     "extra":["Activité","Rubrique Professionnelle","Siège"]},
  # SANS en-tête (positionnel, 14 colonnes vérifiées sur 2 lignes réelles) :
  # 0=MES 1=siret 2=? 3=NRES 4=societe 5=(parfois ville bis) 6=num_voie 7=rue 8=cp 9=ville 10=FR 11=email 12=nom 13=tel
  "Dep TOTAL PRO Juillet.xlsx": {"kind":"b2b","header":False,"map":{
     "siret":1,"societe":4,"adresse":7,"code_postal":8,"ville":9,"email":11,"nom":12,"tel_standard":13}},
  "Lead telecom Mars.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison sociale","nom":"Nom","prenom":"Prénom","fonction":"Fonction",
     "tel_standard":"Standard","tel_direct":"Ligne directe","mobile":"Mobile","adresse":"Adresse",
     "siret":"SIRET/SIREN","email":"Email"},"extra":["Commentaires"]},
  "Lead telecom 25-03.xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison sociale","nom":"Nom","prenom":"Prénom","fonction":"Fonction",
     "tel_standard":"Standard","tel_direct":"Ligne directe","mobile":"Mobile","adresse":"Adresse",
     "siret":"SIRET/SIREN","email":"Email"},"extra":["Commentaires"]},
  "fichier télécom .xlsx": {"kind":"b2b","header":True,"map":{
     "societe":"Raison Sociale","siren":"Siren","dep":"Dep","tel_standard":"Standard",
     "nom":"Nom","prenom":"Prénom","tel_direct":"Ld","mobile":"Mobile"},
     "extra":["Op. Mobile","N° Mobile","Op Fixe","Op. Net","Type Net","Client"]},
  # Réponses formulaire RDV (vrais prospects B2C : email + mobile). "Nom & prénom" combiné → split.
  "RDV BAR TH173 (réponses).xlsx": {"kind":"b2c","sheet":"Réponses au formulaire 1","header":True,"split_name":True,"map":{
     "nom":"Nom & prénom","adresse":"Adresse","tel_fixe":"Téléphone fixe","mobile":"Téléphone Mobile",
     "email":"Email","code_postal":"Code postal","ville":"Ville"},
     "extra":["Statut","Score","Commercial","Type de chauffage","Type d'habitation","Revenu annuel","Type de Lead"]},
  "Copie de RDV BAR TH173 (réponses).xlsx": {"kind":"b2c","sheet":"Réponses au formulaire 1","header":True,"split_name":True,"map":{
     "nom":"Nom & prénom","adresse":"Adresse","tel_fixe":"Téléphone fixe","mobile":"Téléphone Mobile",
     "email":"Email","code_postal":"Code postal","ville":"Ville"},
     "extra":["Statut","Score","Commercial","Type de chauffage","Type d'habitation"]},
  "Document de Devlink Maroc.xlsx": {"kind":"b2b","sheet":"page1","header":True,"map":{
     "prenom":"Prénom","nom":"Nom","societe":"Société","tel_standard":"Téléphone","email":"E-mail",
     "fonction":"Titre","civilite":"Civilité","tel_direct":"Ligne directe","mobile":"Portable","code_postal":"Code postal"},
     "extra":["ID Prospect","Site Web"]},
  "FR_CADASTRE_SAMPLE_50k_2022-08-18.xlsx": {"kind":"b2c","sheet":"Worksheet","header":True,"map":{
     "prenom":"Prenom","nom":"Nom","civilite":"Civ","dep":"Département","ville":"Ville",
     "code_postal":"CP","adresse":"Adresse"}},
}
# Les 3 "Nouvelle Recherche" partagent le même mapping (gérés par glob dans import_contacts).
NOUVELLE_RECHERCHE = {"kind":"b2b","header":True,"map":{
   "siren":"Siren","siret":"Siret","societe":"Dénomination","adresse":"Adresse",
   "code_postal":"Code postal","naf":"Code APE/NAF","tel_standard":"Téléphone","nom":"Représentant"},
   "extra":["Enseigne","Site Web","Coordonnées"]}
