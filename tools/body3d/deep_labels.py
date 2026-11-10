# The deep muscles taken from the atlas (deep_muscles.txt), by the atlas's own name: Forge's code, Vietnamese,
# English and Latin names, the training group it belongs to (None: none of Forge's 16), which InBody segment
# its part of the body is ("at"), and where it is cut: at the wrist (the finger flexors: their tendons run on
# into a hand the sculpt holds another way) or at the ankle (the toe flexors, under the sculpt's own sole).
def _m(code, vi, en, la, group, at, clip=None):
    return dict(code=code, vi=vi, en=en, la=la, group=group, at=at, clip=clip)


DEEP = {
    "Iliocostalis lumborum muscle": _m("IcL", "Cơ chậu sườn thắt lưng", "Iliocostalis lumborum", "M. iliocostalis lumborum", "lower_back", "trunk"),
    "Iliocostalis thoracis muscle": _m("IcT", "Cơ chậu sườn ngực", "Iliocostalis thoracis", "M. iliocostalis thoracis", "lower_back", "trunk"),
    "Longissimus thoracis muscle": _m("LoT", "Cơ dài ngực", "Longissimus thoracis", "M. longissimus thoracis", "lower_back", "trunk"),
    "Spinalis thoracis muscle": _m("SpT", "Cơ gai ngực", "Spinalis thoracis", "M. spinalis thoracis", "lower_back", "trunk"),
    "Multifidus lumborum muscle": _m("MfL", "Cơ nhiều chân thắt lưng", "Multifidus lumborum", "M. multifidus lumborum", "lower_back", "trunk"),
    "Multifidus thoracis muscle": _m("MfT", "Cơ nhiều chân ngực", "Multifidus thoracis", "M. multifidus thoracis", "lower_back", "trunk"),
    "Semispinalis thoracis muscle": _m("SsT", "Cơ bán gai ngực", "Semispinalis thoracis", "M. semispinalis thoracis", "lower_back", "trunk"),
    "Quadratus lumborum muscle": _m("QL", "Cơ vuông thắt lưng", "Quadratus lumborum", "M. quadratus lumborum", "lower_back", "trunk"),
    "Serratus posterior superior muscle": _m("SPS", "Cơ răng sau trên", "Serratus posterior superior", "M. serratus posterior superior", None, "trunk"),
    "Serratus posterior inferior muscle": _m("SPI", "Cơ răng sau dưới", "Serratus posterior inferior", "M. serratus posterior inferior", None, "trunk"),
    "External intercostal muscles": _m("ICo", "Các cơ gian sườn ngoài", "External intercostals", "Mm. intercostales externi", None, "trunk"),
    "Diaphragm": _m("Dia", "Cơ hoành", "Diaphragm", "Diaphragma", None, "trunk"),
    "Internal abdominal oblique muscle": _m("IO", "Cơ chéo bụng trong", "Internal oblique", "M. obliquus internus abdominis", "abs", "trunk"),
    "Transversus abdominis muscle": _m("TrA", "Cơ ngang bụng", "Transversus abdominis", "M. transversus abdominis", "abs", "trunk"),
    "Pectoralis minor muscle": _m("PMi", "Cơ ngực bé", "Pectoralis minor", "M. pectoralis minor", "chest", "trunk"),
    "Subclavius muscle": _m("Scl", "Cơ dưới đòn", "Subclavius", "M. subclavius", None, "trunk"),
    "Psoas major": _m("Ps", "Cơ thắt lưng lớn", "Psoas major", "M. psoas major", None, "trunk"),
    "Iliacus muscle": _m("Ili", "Cơ chậu", "Iliacus", "M. iliacus", None, "trunk"),
    "Subscapularis muscle": _m("SSc", "Cơ dưới vai", "Subscapularis", "M. subscapularis", "upper_back", "trunk"),
    "Supraspinatus muscle": _m("SSp", "Cơ trên gai", "Supraspinatus", "M. supraspinatus", "upper_back", "trunk"),
    "Coracobrachialis muscle": _m("CB", "Cơ quạ cánh tay", "Coracobrachialis", "M. coracobrachialis", None, "arm"),
    "Gluteus minimus muscle": _m("GMi", "Cơ mông bé", "Gluteus minimus", "M. gluteus minimus", "glutes", "trunk"),
    "Piriformis muscle": _m("Pir", "Cơ hình lê", "Piriformis", "M. piriformis", "glutes", "trunk"),
    "Obturator internus": _m("OI", "Cơ bịt trong", "Obturator internus", "M. obturatorius internus", "glutes", "trunk"),
    "Superior gemellus muscle": _m("GeS", "Cơ sinh đôi trên", "Superior gemellus", "M. gemellus superior", "glutes", "trunk"),
    "Inferior gemellus muscle": _m("GeI", "Cơ sinh đôi dưới", "Inferior gemellus", "M. gemellus inferior", "glutes", "trunk"),
    "Quadratus femoris muscle": _m("QF", "Cơ vuông đùi", "Quadratus femoris", "M. quadratus femoris", "glutes", "trunk"),
    "Obturator externus": _m("OE", "Cơ bịt ngoài", "Obturator externus", "M. obturatorius externus", "glutes", "trunk"),
    "Adductor brevis": _m("AB", "Cơ khép ngắn", "Adductor brevis", "M. adductor brevis", "adductors", "leg"),
    "Popliteus muscle": _m("Pop", "Cơ khoeo", "Popliteus", "M. popliteus", None, "leg"),
    "Tibialis posterior muscle": _m("TP", "Cơ chày sau", "Tibialis posterior", "M. tibialis posterior", "calves", "leg", "ankle"),
    "Flexor digitorum longus": _m("FDL", "Cơ gấp các ngón chân dài", "Flexor digitorum longus", "M. flexor digitorum longus", "calves", "leg", "ankle"),
    "Flexor hallucis longus": _m("FHL", "Cơ gấp ngón cái chân dài", "Flexor hallucis longus", "M. flexor hallucis longus", "calves", "leg", "ankle"),
    "Flexor digitorum profundus": _m("FDP", "Cơ gấp các ngón tay sâu", "Flexor digitorum profundus", "M. flexor digitorum profundus", "forearms", "arm", "wrist"),
    "Flexor pollicis longus": _m("FPL", "Cơ gấp ngón cái dài", "Flexor pollicis longus", "M. flexor pollicis longus", "forearms", "arm", "wrist"),
    "Supinator": _m("Sup", "Cơ ngửa", "Supinator", "M. supinator", "forearms", "arm"),
    "Pronator quadratus": _m("PQ", "Cơ sấp vuông", "Pronator quadratus", "M. pronator quadratus", "forearms", "arm"),
}
