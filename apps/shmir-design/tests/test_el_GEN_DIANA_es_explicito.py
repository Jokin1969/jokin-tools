"""El gen contra el que se diseña se enseña EXPLÍCITO, y sale de la procedencia.

Regla 5: escrito antes de la funcionalidad. Regla 6: lo decide `presentation`, la
página sólo lo pinta. Datos reales: `reference.REFERENCES` (sin secuencias inventadas,
regla 1).

El gen NO es configuración de la app: entra con la SECUENCIA. Cambiar de gen es el
MISMO gesto que cambiar de especie (ratón→humano) —subir otro transcrito—, no una rama
distinta. Esto fija dos cosas:

  · cuando el mRNA coincide con una referencia verificada, el gen y su accession salen
    de ella, con sello de procedencia;
  · cuando no, se diseña contra un gen que declara quien sube —legítimo— y se DICE que
    no lleva sello, en vez de callarlo.
"""

import unittest
from pathlib import Path

from shmir_design import presentation, reference


class TestElGenSaleDeLaReferencia(unittest.TestCase):
    def test_con_referencia_verificada_sale_el_gen_y_su_accession(self):
        ref = reference.REFERENCES["NM_011170.3"]
        etiqueta = presentation.target_gene_label(ref, species="Mus musculus")
        self.assertEqual(etiqueta["gen"], "Prnp")
        self.assertEqual(etiqueta["accession"], "NM_011170.3")
        self.assertTrue(etiqueta["verificado"])
        self.assertIn("Prnp", etiqueta["texto"])
        self.assertIn("NM_011170.3", etiqueta["texto"])

    def test_el_humano_es_OTRO_registro_por_la_MISMA_via(self):
        # Cambiar de organismo (y el día de mañana de gen) es subir otro transcrito:
        # no hay rama especial, sale de su propia referencia.
        ref = reference.REFERENCES["NM_000311.5"]
        etiqueta = presentation.target_gene_label(ref, species="Homo sapiens")
        self.assertEqual(etiqueta["gen"], "PRNP")
        self.assertEqual(etiqueta["accession"], "NM_000311.5")
        self.assertTrue(etiqueta["verificado"])

    def test_sin_referencia_el_gen_lo_declara_quien_sube_y_se_DICE(self):
        etiqueta = presentation.target_gene_label(None, species="Mus musculus")
        self.assertFalse(etiqueta["verificado"])
        self.assertIsNone(etiqueta["gen"])
        self.assertIn("declarado por ti", etiqueta["texto"].lower())
        # No se inventa un accession donde no lo hay (celda vacía, nunca de relleno).
        self.assertIsNone(etiqueta["accession"])

    def test_la_PAGINA_lo_pinta_no_lo_arma_ella(self):
        # Regla 6: la vista llama a la función; no construye el texto por su cuenta.
        pagina = (
            Path(__file__).resolve().parent.parent / "ui" / "streamlit_app.py"
        ).read_text(encoding="utf-8")
        self.assertIn("target_gene_label(", pagina)


if __name__ == "__main__":
    unittest.main()
