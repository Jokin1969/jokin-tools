"""El bloque NOT_RUN de la carga de seed, en la pantalla, se parte en titular (el
estado, visible) y detalle (el «por qué» largo, plegable). Regla 5: escrito antes.
Regla 6: lo decide `presentation`.

El `texto` entero NO se toca —lo leen el informe (golden) y el CSV, que no tienen dónde
plegar—; `detalle` se DERIVA de `texto` quitando el titular, así que no hay dos versiones
que puedan discrepar. Lo que NO se esconde es el NOT_RUN: va en el titular, visible.

Sin almacén (`stores=None`) se llega al caso NOT_RUN sin fixtures: es el camino del CLI.
"""

import unittest

from shmir_design import presentation


class TestLaCargaDeSeedSeParte(unittest.TestCase):
    def setUp(self):
        self.vista = presentation.seed_load_reference(
            stores=None, species="Mus musculus", starts=(60,)
        )

    def test_es_el_caso_NOT_RUN(self):
        self.assertFalse(self.vista["hay"])

    def test_el_estado_va_en_el_titular_corto(self):
        self.assertIn("NOT_RUN", self.vista["titular"])
        # El «por qué» largo NO está en el titular.
        self.assertNotIn("PERCENTIL", self.vista["titular"])
        self.assertLess(len(self.vista["titular"]), 80)

    def test_el_por_que_largo_va_al_detalle(self):
        self.assertIn("PERCENTIL", self.vista["detalle"])

    def test_el_texto_entero_sigue_intacto(self):
        # Empieza por el titular y contiene el detalle: el que lee el informe y el CSV
        # es el mismo de antes, sin partir.
        self.assertTrue(self.vista["texto"].startswith(self.vista["titular"]))
        self.assertIn(self.vista["detalle"], self.vista["texto"])

    def test_la_PAGINA_usa_titular_y_detalle(self):
        from pathlib import Path
        pagina = (
            Path(__file__).resolve().parent.parent / "ui" / "streamlit_app.py"
        ).read_text(encoding="utf-8")
        self.assertIn('referencia_carga["titular"]', pagina)
        self.assertIn('referencia_carga["detalle"]', pagina)


if __name__ == "__main__":
    unittest.main()
