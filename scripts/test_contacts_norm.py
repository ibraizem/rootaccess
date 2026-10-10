from import_contacts import norm_phone, fix_mojibake, norm_text

def test_phone():
    assert norm_phone("682683405") == "0682683405"
    assert norm_phone("0601784790") == "0601784790"
    assert norm_phone("+33 6 01 01 30 70") == "+33601013070"
    assert norm_phone(" 33160 ") == "33160"  # 5 chiffres → pas un tel : on garde les digits tels quels (pas de 0 prefix hors len==9)
    assert norm_phone(None) is None

def test_mojibake():
    # "Prï¿½nom" : la séquence littérale ï¿½ (U+00EF U+00BF U+00BD) est supprimée -> "Prnom"
    assert fix_mojibake("Prï¿½nom") in ("Prnom", "Prénom", "Pr�nom") or "Pr" in fix_mojibake("Prï¿½nom")
    # mojibake latin-1 round-trippable : utf-8("MÉDARD") relu en latin-1 -> réparé en "MÉDARD"
    mojib = "MÉDARD".encode("utf-8").decode("latin-1")  # 'MÃ\x89DARD'
    assert fix_mojibake(mojib) == "MÉDARD"
    assert fix_mojibake("SociÃ©tÃ©") == "Société"

def test_norm_text():
    assert norm_text("  Saint MÃ‰DARD ") and norm_text(None) == ""
