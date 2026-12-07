"""El estado del informe, en la PANTALLA, se parte en titular (visible) y detalle
(plegable). Regla 5: escrito antes. Regla 6: lo decide `presentation`.

`informe_state_text` devuelve el texto entero y NO se toca —lo sigue usando el bloque
exportable, que no tiene dónde plegar—. En la pantalla, en cambio, el ESTADO (PARCIAL /
COMPLETO) es lo que hay que ver de un vistazo, y el «qué significa» largo estorba apilado:
va a un expander. Lo que NO se esconde es el estado — va en el titular, visible siempre,
que es la regla del proyecto: un NOT_RUN/PARCIAL en un anexo se lee después de haber
creído la tabla.

El documento aquí es un stub de control (state + open_fronts), no una secuencia: la
regla 1 prohíbe fabricar SECUENCIAS, no un enum de estado.
"""

import unittest
from types import SimpleNamespace

from shmir_design import presentation
from shmir_design.informe_doc import WHAT_PARTIAL_MEANS


class TestElEstadoSeParte(unittest.TestCase):
    def test_PARCIAL_el_estado_va_en_el_titular_visible(self):
        doc = SimpleNamespace(state="PARCIAL", open_fronts=["especificidad", "seed"])
        partes = presentation.informe_state_parts(doc)
        self.assertTrue(partes["parcial"])
        self.assertIn("PARCIAL", partes["titular"])
        # El titular es corto: no arrastra el párrafo del «qué significa».
        self.assertNotIn("no haber comprobado algo", partes["titular"])

    def test_PARCIAL_el_por_que_largo_va_al_detalle_plegable(self):
        doc = SimpleNamespace(state="PARCIAL", open_fronts=["especificidad", "seed"])
        partes = presentation.informe_state_parts(doc)
        self.assertIn(WHAT_PARTIAL_MEANS, partes["detalle"])
        # Los frentes abiertos siguen nombrados, en el detalle.
        self.assertIn("especificidad", partes["detalle"])
        self.assertIn("seed", partes["detalle"])

    def test_COMPLETO(self):
        doc = SimpleNamespace(state="COMPLETO", open_fronts=[])
        partes = presentation.informe_state_parts(doc)
        self.assertFalse(partes["parcial"])
        self.assertIn("COMPLETO", partes["titular"])
        self.assertTrue(partes["detalle"])

    def test_la_PAGINA_usa_las_partes_no_el_texto_entero(self):
        from pathlib import Path
        pagina = (
            Path(__file__).resolve().parent.parent / "ui" / "streamlit_app.py"
        ).read_text(encoding="utf-8")
        self.assertIn("informe_state_parts(", pagina)


if __name__ == "__main__":
    unittest.main()
