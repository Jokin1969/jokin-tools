"""Interfaz Streamlit sobre el nucleo de shmir-design.

**Esta capa no tiene logica.** Todo lo que decide algo —el semaforo, las filas de las
tablas, el mapa, los ficheros de salida— vive en `shmir_design/presentation.py` y en el
resto del nucleo, y tiene tests. Aqui solo se recogen entradas, se llama y se pinta.

    pip install -r apps/shmir-design/requirements-ui.txt
    streamlit run apps/shmir-design/ui/streamlit_app.py

El nucleo sigue siendo stdlib pura: Streamlit es una dependencia SOLO de esta interfaz
(ver `docs/dependencias-autorizadas.md`). El CLI funciona sin ella.
"""

from __future__ import annotations

import sys
import tempfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import streamlit as st  # noqa: E402
from streamlit import config  # noqa: E402

from shmir_design.errors import ShmirDesignError  # noqa: E402
from shmir_design import segunda_via  # noqa: E402
from shmir_design.external_score import EXTERNAL_TOOLS  # noqa: E402
from shmir_design.fetch import parse_fasta_payload  # noqa: E402
from shmir_design.hard_filters import DEFAULT_THRESHOLDS, Thresholds  # noqa: E402
from shmir_design.blast import DEFAULTS as DEFAULT_BLAST  # noqa: E402
from shmir_design.seed_scan import DEFAULTS as SEED_DEFAULTS  # noqa: E402
from shmir_design.offtarget import DEFAULTS as OFFTARGET_DEFAULTS  # noqa: E402
from shmir_design.offtarget import WHY_THE_EXPECTED_DIFFERS  # noqa: E402
from shmir_design.masking import RepeatMask  # noqa: E402
from shmir_design.outputs import output_name  # noqa: E402
from shmir_design.polya import normalize_sequence  # noqa: E402
from shmir_design.presentation import (  # noqa: E402
    TABLE_ICON_NOTE,
    integer_columns,
    table_cells,
    table_tsv,
    ACCION_DISENAR,
    ACCION_ESTIMAR,
    BLAST_MODAL_NOTE,
    build_banner,
    design_action,
    arms_rows,
    arms_warning,
    control_choices,
    control_panel,
    cassette_sequence,
    anatomy_payload,
    load_stores,
    cached_run,
    deposit_fingerprint,
    run_allowed,
    run_fingerprint,
    intron_architecture_note,
    intron_geometry_text,
    stored_runs_note,
    upload_path,
    anatomy_source_label,
    chosen_starts,
    panel_frame,
    saved_selection_note,
    scope_rows,
    selection_notes,
    obsolete_rows,
    has_selection,
    project_banner,
    variant_proposal_for,
    variant_rows,
    reference_delete,
    reference_delete_plan,
    reference_download,
    reference_manager_rows,
    reference_preview,
    reference_replace_plan,
    library_delete,
    library_file,
    library_note,
    link_usable,
    library_rows,
    library_save,
    project_create,
    project_list,
    PAGE_COLORS,
    TABLE_COPY_FEEDBACK,
    page_stylesheet,
    table_actions,
    PROJECT_ENTRY_HELP,
    PROJECT_PENDING_NOTE,
    DOWNLOAD_FAILED_NOTE,
    PROVENANCE_MISSING_NOTE,
    PROJECT_RENAME_HELP,
    PROJECT_SAVE_TOGGLE,
    PROJECT_RESUMED_NOTE,
    PROJECT_RESUME_HELP,
    project_open,
    project_resume,
    project_target,
    PROJECT_NEW_OPTION,
    upload_allowed,
    project_rows,
    project_options,
    projects_location,
    declare_provenance,
    project_rename,
    project_export,
    project_delete_plan,
    project_delete,
    date_text,
    DOWNLOAD_BUTTON_BACKUP,
    DOWNLOAD_BUTTON_RESULTS,
    downloads_zip,
    today_text,
    DATE_PICKER_NOTE,
    projects_root,
    save_blast_run,
    save_offtarget_run,
    save_seed_run,
    run_configuration,
    save_selection,
    selection_configuration_state,
    save_splice_run,
    splice_run_from_scan,
    selected_starts,
    splice_construction_rows,
    splice_context_note,
    splice_fasta_name,
    splice_panel_summary,
    CASETE_NO_COINCIDE,
    DEPOSITO_DISTINTO,
    DEPOSITO_MISMO_DIRECTORIO,
    CASETE_SIN_COMPROBAR,
    cassette_deposit_check,
    deposit_vs_versioned,
    splice_constructions,
    SPLICE_CONTEXT_DEFAULT,
    SPLICE_CONTEXT_MAX,
    splice_exclusive_rows,
    splice_executor_text,
    splice_folding_rows,
    splice_guide_dependent_rows,
    splice_highlights,
    splice_intron_rows,
    splice_module_of,
    splice_modulation_note,
    splice_modulation_rows,
    splice_query_text,
    splice_result_rows,
    GUARDADA_SI,
    run_saved_state,
    splice_edge_note,
    splice_scan_from_result,
    splice_warning_rows,
    WHY_NO_GLOBAL_TOGGLE,
    REFINEMENT_FRAMING,
    WHY_TWO_MOMENTS,
    design_files_rows,
    refinement_panel,
    accept_reference_upload,
    backup_inventory,
    build_backup,
    WHY_A_BACKUP_BUTTON,
    reference_panel_rows,
    reference_panel_summary,
    species_choice_note,
    species_default,
    species_needs_name,
    species_options,
    steps_rows,
    blast_candidate_rows,
    blast_command_text,
    blast_defaults_for,
    front_card_rows,
    fronts_closed_over_panel,
    QUITAR_SUBIDA_AYUDA,
    duplicated_runs_note,
    panel_states_by_front,
    pending_after_duplicate,
    verdicts_changed,
    folding_capability,
    folding_contrast_rows,
    folding_highlights,
    check_can_emit_dna,
    front_progress,
    informe_documento,
    informe_files,
    informe_state_parts,
    obtencion_rows,
    offtarget_catalog_from_deposit,
    offtarget_catalog_options,
    offtarget_catalog_summary,
    WHY_TWO_CATALOGUES,
    WHY_TWO_MIRNA_SETS,
    MIRNA_AXIS_IS_ONE_FILE,
    seed_axis_options,
    seed_axis_missing_text,
    blast_database_from_deposit,
    deposit_for_run,
    deposit_note,
    offtarget_control_rows,
    offtarget_highlights,
    offtarget_limitation_rows,
    offtarget_params_from_form,
    offtarget_placeholder,
    offtarget_result_rows,
    offtarget_route_text,
    offtarget_run,
    offtarget_run_from_scan,
    offtarget_self_count_rows,
    offtarget_setting_rows,
    offtarget_upload_rows,
    offtarget_upper_bound,
    seed_highlights,
    immune_panel_members,
    immune_replacements,
    selection_warnings,
    EXPORT_VS_ICONO_NOTE,
    selected_export_file,
    site_table_rows,
    TABLE_SCOPE_NOTE,
    vector_note,
    seed_load_placeholder,
    seed_load_highlights,
    seed_load_reference,
    seed_preview_rows,
    seed_setting_rows,
    seed_source_text,
    seed_params_from_form,
    seed_result_rows,
    seed_run,
    seed_run_from_scan,
    blast_params_from_form,
    blast_run_from_upload,
    blast_executor_text,
    blast_query,
    blast_readiness,
    blast_setting_rows,
    blast_warnings,
    anatomy_reliability,
    anatomy_rows,
    candidate_rows,
    target_gene_label,
    connected_panel,
    cost_text,
    map_svg,
    page_run,
    block_rows,
    ASSEMBLY_NEEDS_BOTH,
    FRAGMENT_NEEDS_CASSETTE,
    assembly_report,
    fragment_bundle,
    fragment_fasta_text,
    fragment_files,
    fragment_rows,
    conservation_for,
    output_bundle,
    status_light,
    step_plain,
    species_plain,
    semaforo_plain,
    APP_PURPOSE,
    WHAT_YOU_NEED,
    CANDIDATES_ARE_NOT_THE_END,
    BUTTON_DESIGN,
    BUTTON_ESTIMATE,
    BUTTON_CONTINUE,
    window_rows,
)
from shmir_design.anatomy import Anatomy, RegionSource  # noqa: E402
from shmir_design.filters import OBSOLETO_NOTE, FilterState  # noqa: E402
from shmir_design.reference import (  # noqa: E402
    REFERENCES,
    extract_3utr,
    sequence_md5,
)
from shmir_design.resources import load_from_manifest  # noqa: E402
from shmir_design.trabajo import (  # noqa: E402
    WHY_A_WORKING_DIR,
    is_declared,
    reference_dir,
)
from shmir_design.species import resolve as resolve_species  # noqa: E402
from shmir_design.resolve import check_boundaries, resolve_anatomy  # noqa: E402
from shmir_design.scaffold import SGEP_SCAFFOLD, load_scaffold  # noqa: E402
from shmir_design.seeds import BOOTSTRAP_SEEDS, parse_seed_table  # noqa: E402
from shmir_design.selection import (  # noqa: E402
    DEFAULT_CANDIDATES,
    DEFAULT_MIN_SPACING,
    SelectionConfig,
    default_config,
)

COLORES = {"verde": ("#2f7d5d", "🟢"), "ambar": ("#b58900", "🟠")}


def _panel_biblioteca(ranura: str, subido, *, ayuda: str = ""):
    """Un hueco del paso 2 con su biblioteca: guardar, elegir uno guardado, borrar.

    Devuelve LO QUE HAY QUE USAR: lo subido si se subió algo, y si no el elegido de la
    biblioteca. La página no decide nada aquí — las filas vienen montadas de
    `presentation` y el fichero guardado llega con la MISMA forma que uno subido, así
    que aguas abajo nadie se entera de por dónde vino.
    """
    filas = library_rows(ranura)
    with st.expander(f"📁 Guardados ({len(filas)})", expanded=False):
        st.caption(library_note())
        if subido is not None:
            # Guardar en la biblioteca pasa AHORA, asi que el calendario viene con
            # hoy. La conversion la hace `date_text`, no la pagina: `_hoy()` vivia aqui
            # y era formato en la pagina (regla 6), con un docstring que ademas decia
            # que las fechas de procedencia «se teclean» — que ya no es verdad.
            fecha = date_text(
                st.date_input(
                    "Fecha", value="today", key=f"bib_fecha_{ranura}",
                    format="YYYY-MM-DD",
                    help="La que queda registrada junto al fichero.",
                )
            )
            if st.button(f"Guardar «{subido.name}»", key=f"bib_add_{ranura}"):
                try:
                    fila = library_save(ranura, subido, date=fecha)
                except (ShmirDesignError, ValueError) as exc:
                    # rule2-ok: frontera de la interfaz. El motivo se enseña entero.
                    st.error(f"**NO se guardó** — {exc}")
                else:
                    st.success(f"Guardado: {fila['etiqueta']}")
                    st.rerun()
        if not filas:
            st.info("Nada guardado todavía en este hueco.")
            return subido

        elegido = st.selectbox(
            "Usar uno guardado",
            [f["id"] for f in filas],
            index=None,
            placeholder="ninguno",
            format_func=lambda i: next(f["etiqueta"] for f in filas if f["id"] == i),
            key=f"bib_pick_{ranura}",
            help=ayuda or None,
        )
        for fila in filas:
            if st.button(f"Borrar {fila['nombre']}", key=f"bib_del_{ranura}_{fila['id']}"):
                try:
                    ido = library_delete(ranura, fila["id"])
                except ShmirDesignError as exc:
                    # rule2-ok: frontera de la interfaz.
                    st.error(f"**NO se borró** — {exc}")
                else:
                    st.warning(f"Borrado: {ido}")
                    st.rerun()

    if subido is not None:
        return subido
    if elegido:
        return library_file(ranura, elegido)
    return None


def _read_upload(upload) -> str:
    return upload.getvalue().decode("utf-8")


def _fasta_sequence(upload) -> str:
    """Parseo y validacion con las mismas funciones que usa el CLI."""
    _, secuencia = parse_fasta_payload(_read_upload(upload), source=upload.name)
    return normalize_sequence(secuencia, name=f"secuencia de {upload.name}")


PISTA_UI = (
    "\nEn esta pagina: sube el `.gb` del RefSeq junto al FASTA, o declara las "
    "coordenadas\ndel CDS, o marca la casilla que dice que lo que has subido YA es el "
    "3'UTR."
)


def anatomia(sequence: str, etiqueta: str, genbank_file):
    """Resuelve la anatomia por las mismas tres vias que el CLI, o aborta.

    Aqui NO hay ningun valor por defecto que convierta un "no se" en un "todo es
    3'UTR": esa era la version anterior, y por eso un mRNA completo se tilaba entero
    como si fuera 3'UTR sin que nadie lo hubiera declarado. La decision la toma
    `resolve.resolve_anatomy`, que es la misma funcion que usa la consola.
    """
    md5 = sequence_md5(sequence)
    for reference in REFERENCES.values():
        if reference.md5 == md5:
            return reference, Anatomy.from_cds(
                cds=reference.cds,
                length=len(sequence),
                source=RegionSource.FIXTURE_VERIFICADO,
            )

    st.warning(
        f"**{etiqueta}**: el mRNA no coincide con ninguna referencia verificada "
        f"(md5 `{md5}`). No hay detección de ORF en el núcleo, así que la anatomía la "
        f"declaras tu — y hasta que la declares no se tila nada."
    )
    if genbank_file is not None:
        ruta = upload_path(tempfile.mkdtemp(), genbank_file.name)
        ruta.write_bytes(genbank_file.getvalue())
        return None, resolve_anatomy(
            name=etiqueta, sequence=sequence, genbank=ruta, hint=PISTA_UI
        )

    ya_es_utr3 = st.checkbox(
        f"{etiqueta} — lo que he subido YA es el 3'UTR entero",
        key=f"{etiqueta}_ya_utr3",
        help="Marca esto solo si el FASTA no lleva ni 5'UTR ni CDS.",
    )
    if ya_es_utr3:
        return None, resolve_anatomy(
            name=etiqueta, sequence=sequence, whole_is_utr3=True, hint=PISTA_UI
        )

    declarar = st.checkbox(
        f"{etiqueta} — declarar las coordenadas del CDS a mano",
        key=f"{etiqueta}_declarar_cds",
        help="1-based e inclusivas, como las escribe GenBank. El codón de parada se "
             "comprueba: es lo que caza el off-by-one.",
    )
    if not declarar:
        # Sin via elegida no se sigue. El mensaje es el del nucleo, con las tres vias.
        return None, resolve_anatomy(
            name=etiqueta, sequence=sequence, hint=PISTA_UI
        )
    inicio = st.number_input(
        f"{etiqueta} — inicio del CDS (1-based)",
        min_value=1, max_value=len(sequence), value=1,
        key=f"{etiqueta}_cds_inicio",
    )
    fin = st.number_input(
        f"{etiqueta} — fin del CDS (incluye el codón de parada)",
        min_value=int(inicio), max_value=len(sequence), value=len(sequence),
        key=f"{etiqueta}_cds_fin",
    )
    return None, resolve_anatomy(
        name=etiqueta, sequence=sequence, cds=(int(inicio), int(fin)), hint=PISTA_UI
    )


def panel_umbrales():
    """TODOS los ajustes avanzados, colapsados en UN expander del sidebar.

    Los valores por defecto son los verificados del proyecto —casi nadie los toca—,
    así que no deben competir por la primera pantalla con la única decisión que de
    verdad importa (la especie). Antes estos controles vivían repartidos: unos aquí
    (umbrales, selección) y otros sueltos en el cuerpo de `main` (accesibilidad,
    recursos externos), los dos grupos a peso completo en el sidebar. Ahora van juntos
    y plegados.

    Esto NO mueve ninguna decisión al sidebar: la página sigue sin lógica (regla 6);
    sólo reagrupa controles que ya existían y devuelve lo mismo que antes (más los
    cuatro recursos que antes leía `main`). `AppTest` recorre el interior de un
    expander —comprobado con una sonda—, así que los tests de `app.sidebar.number_input`
    lo siguen viendo. El campo «gen diana» NO vuelve: las variantes se declaran por
    especie en `data/diana/variantes.toml`, no se teclean.
    """
    with st.sidebar.expander(
        "⚙ Ajustes avanzados — los valores por defecto ya son los verificados",
        expanded=False,
    ):
        st.caption(
            "Cada control trae su valor por defecto, que es el verificado del "
            "proyecto. Normalmente no se tocan."
        )
        st.markdown("**Umbrales**")
        gc_min = st.number_input(
            f"GC mínimo (por defecto: {DEFAULT_THRESHOLDS.gc_min})",
            0.0, 1.0, DEFAULT_THRESHOLDS.gc_min, step=0.01,
        )
        gc_max = st.number_input(
            f"GC máximo (por defecto: {DEFAULT_THRESHOLDS.gc_max})",
            0.0, 1.0, DEFAULT_THRESHOLDS.gc_max, step=0.01,
        )
        homopolimero = st.number_input(
            f"Homopolímero máximo (por defecto: {DEFAULT_THRESHOLDS.max_homopolymer})",
            1, 22, DEFAULT_THRESHOLDS.max_homopolymer,
        )
        asimetria = st.number_input(
            f"Asimetría mínima, kcal/mol (por defecto: {DEFAULT_THRESHOLDS.min_asymmetry})",
            -10.0, 10.0, DEFAULT_THRESHOLDS.min_asymmetry, step=0.1,
        )
        flanco = st.number_input(
            f"Flanco prohibido alrededor de la señal polyA, nt "
            f"(por defecto: {DEFAULT_THRESHOLDS.polya_flank})",
            0, 200, DEFAULT_THRESHOLDS.polya_flank,
        )

        st.markdown("**Selección**")
        candidatos = st.number_input(
            f"Candidatos por especie (por defecto: {DEFAULT_CANDIDATES})",
            1, 100, DEFAULT_CANDIDATES,
        )
        espaciado = st.number_input(
            f"Espaciado mínimo entre sitios, nt (por defecto: {DEFAULT_MIN_SPACING})",
            0, 2000, DEFAULT_MIN_SPACING,
            help="Se mide entre las posiciones de inicio de los candidatos elegidos.",
        )
        bloque = st.number_input(
            "Longitud mínima de bloque conservado, nt (por defecto: 15)", 4, 200, 15
        )

        st.markdown("**Otros**")
        accesibilidad = st.checkbox(
            "Calcular accesibilidad (lento)",
            help="Criterio de desempate, nunca filtro. Añade dos plegados por candidato.",
        )

        st.markdown("**Recursos externos (opcionales)**")
        seeds_file = st.file_uploader("Tabla de seeds `seed familia`", type=["txt", "tsv"])
        usar_arranque = st.checkbox(
            "Usar la lista de arranque de 12 seeds (mecánica, NO filtro real)"
        )
        repeats_file = st.file_uploader(
            "Repeticiones `inicio fin`", type=["txt", "tsv", "bed"]
        )
        scaffold_file = st.file_uploader("Andamio (TOML)", type=["toml"])

    return (
        Thresholds(
            gc_min=float(gc_min),
            gc_max=float(gc_max),
            max_homopolymer=int(homopolimero),
            min_asymmetry=float(asimetria),
            polya_flank=int(flanco),
        ),
        # `default_config` y no `SelectionConfig`: la cuota de inmunes va emparejada
        # con su frontera y `SelectionConfig` a secas no la lleva. Sin esto, la página
        # daba un panel con TRES inmunes mientras el golden daba cuatro — o sea, lo que
        # se revisa y lo que se ve dejaban de ser lo mismo.
        default_config(n_candidates=int(candidatos), min_spacing=int(espaciado)),
        int(bloque),
        accesibilidad,
        seeds_file,
        usar_arranque,
        repeats_file,
        scaffold_file,
    )


def semaforo(luz) -> None:
    """Titular corto, que hacer, y el detalle PLEGADO.

    Era un parrafo de siete lineas que empezaba por «Faltan 4 de 10 filtros» y metia
    dentro las tres cuentas de ventanas. Todo cierto, y nadie lo lee entero: lo primero
    que se ve tiene que caber de un vistazo. El texto lo arma `semaforo_plain`, no esta
    funcion — aqui no se decide nada (regla 6).
    """
    color, emoji = COLORES[luz.color]
    llano = semaforo_plain(luz)
    st.markdown(
        f'<div style="border-left:8px solid {color};background:#faf8f3;'
        f'padding:18px 22px;border-radius:8px;margin-bottom:16px">'
        f'<div style="font-size:1.25rem;font-weight:700;color:{color}">'
        f"{emoji} {llano['titular']}</div>"
        f'<div style="color:#4a443a;margin-top:8px;font-size:1.02rem">'
        f"{llano['que_hacer']}</div></div>",
        unsafe_allow_html=True,
    )
    with st.expander("Las cifras de la corrida"):
        st.caption(llano["detalle"])


def _utr3(secuencia: str, anat) -> str:
    """El tramo 3'UTR de la secuencia, segun la anatomia ya resuelta."""
    inicio, fin = anat.utr3
    return secuencia[inicio - 1 : fin]


def bloque_especie(nombre, transcrito, secuencia, anat, umbrales, config, seeds, mask,
                   scaffold, conservacion, recursos, accesibilidad,
                   proyecto=None) -> dict[str, str]:
    st.subheader(f"{nombre}")
    # EL GEN DIANA, EXPLÍCITO y arriba. El gen entra con la SECUENCIA, no es config: lo
    # decide `presentation.target_gene_label` a partir de la referencia que el md5
    # emparejó —o dice que lo declara quien sube—. Hacerlo visible es lo que convierte
    # «cambiar de gen» en el mismo gesto que cambiar de especie: subir otro transcrito.
    gen = target_gene_label(transcrito, species=nombre)
    (st.success if gen["verificado"] else st.info)(gen["texto"])
    # El camino de la corrida vive en `presentation.page_run`, no aquí. Esta página lo
    # rehacía a mano —tilaba y seleccionaba por su cuenta— y por eso se quedó sin la
    # tabla de APA medido que el CLI sí aplica: el mismo mRNA daba un panel por consola y
    # otro por navegador. Es la lección de `resolve.py`, y la cazó el análisis de
    # ALCANZABILIDAD: `page_run` existía, estaba testado y **nadie lo llamaba**.
    corrida = page_run(
        species=nombre, sequence=secuencia, anatomy=anat, thresholds=umbrales,
        config=config, seeds=seeds, mask=mask, accessibility=accesibilidad,
        resources=recursos,
    )
    tiling, seleccion, utr3 = corrida.tiling, corrida.selection, corrida.utr3

    # LO QUE LA SELECCION TIENE QUE DECIR DE SI MISMA, y sobre todo: «se pedian 50
    # candidatos y solo salen 14, el espaciado no deja mas». El nucleo lo apuntaba desde
    # siempre y solo lo emitia el informe de texto del CLI, asi que quien subia el numero
    # en la barra lateral veia la MISMA tabla y concluia, con razon, que la app no le
    # hacia caso. Un parametro que no hace lo que dice y no lo dice es un parametro que
    # miente (principio nº 23).
    # Y una DECISION registrada —un candidato retirado del panel— no se pinta en rojo:
    # sale en todas las corridas de esa secuencia, y un aviso permanente deja de leerse.
    # Quien decide cual es cual es `presentation` (regla 6), no esta linea.
    # Los AVISOS accionables (p. ej. «se pedían 50, salen 14») van visibles. Las
    # DECISIONES registradas (retirada de un candidato, inmunes al corte) NO son avisos:
    # salen en todas las corridas de esa secuencia, así que apiladas a tamaño completo
    # son un muro permanente — van a un expander, presentes y a un clic. Quién es cuál lo
    # decide `presentation` con `avisa` (regla 6), no esta línea.
    notas = selection_notes(seleccion)
    for nota in notas:
        if nota["avisa"]:
            st.warning(nota["texto"])
    decisiones = [n for n in notas if not n["avisa"]]
    if decisiones:
        with st.expander(f"Decisiones registradas de la selección ({len(decisiones)})"):
            for nota in decisiones:
                st.caption(nota["texto"])

    # EL SEMAFORO TAMBIEN LEE LOS ALMACENES. Contaba los filtros de la ventana, que no
    # saben nada del registro del proyecto: decia «6 de 10» con una corrida de BLAST
    # valida guardada. Los almacenes se cargan UNA vez y los usan los cuatro
    # consumidores —semaforo, tabla, tarjetas e informe—, que es lo que faltaba.
    almacenes = load_stores(proyecto) if proyecto is not None else None
    panel_abierto = chosen_starts(seleccion)
    # Y UN FRENTE CIERRA IGUAL POR FICHERO QUE POR CORRIDA. Con solo los almacenes, el
    # semaforo daba por abierto `transgen` con `aav_casete.fa` cargado y los diez
    # candidatos en `PASS` — la tarjeta gris al lado de su propia columna en verde.
    vista_del_panel = panel_states_by_front(
        tiling, seleccion, species=nombre, stores=almacenes
    )
    frentes_cerrados = fronts_closed_over_panel(
        vista_del_panel["estados"],
        starts=panel_abierto,
        # EL MARCO, que hace falta para NOMBRAR a los que faltan. Lo decide
        # `presentation`; aquí sólo se pasa la selección que ya está delante.
        frame=panel_frame(seleccion),
        origins=vista_del_panel["origenes"],
    )
    semaforo(status_light(seleccion, resueltos=tuple(frentes_cerrados)))

    st.markdown("**Anatomía del transcrito**")
    _tabla(
        anatomy_rows(transcrito, utr3_length=len(utr3), anatomy=anat), hide_index=True, nombre="anatomy_rows.tsv", clave="tb_anatomy_rows")

    st.markdown("**Mapa del 3'UTR**")
    st.html(map_svg(tiling, seleccion, conservation=conservacion, species=nombre))

    # La frontera del 3'UTR: de una ANOTACION o de una declaracion. No es lo mismo, y
    # lo que cuelga de ella no puede salir igual en los dos casos.
    fiabilidad = anatomy_reliability(anat)
    (st.success if fiabilidad["fiable"] else st.warning)(fiabilidad["texto"])

    st.markdown("**Candidatos** — un estado por filtro, en columnas separadas")
    filas = candidate_rows(seleccion, species=nombre, stores=almacenes)
    if filas:
        _tabla(filas, hide_index=True, nombre="candidatos_por_filtro.tsv", clave="tb_candidatos_por_filtro")
    else:
        st.info("Ningún candidato con estos umbrales.")

    # `carga_seed` SOLA NO SE PUEDE LEER. Es la columna que más discrimina —factor 18
    # entre el mejor y el peor del panel murino— y hasta ahora salía desnuda: sin el
    # percentil contra la nula por permutación no se sabe si es raro, y sin los controles
    # biológicos no se sabe qué es «muchos sitios». Los dos los calcula el modal de
    # off-targets y se leen de la corrida guardada; aquí no se recalcula nada.
    referencia_carga = seed_load_reference(
        stores=almacenes, species=nombre, starts=chosen_starts(seleccion),
    )
    if referencia_carga["hay"]:
        st.caption(referencia_carga["texto"])
    else:
        # NOT_RUN VISIBLE en el titular; el «por qué» largo, plegado. No se esconde el
        # estado —esa es la regla—, sólo la explicación de por qué no se puede leer aún.
        st.warning(referencia_carga["titular"])
        with st.expander("Por qué la carga de seed no se puede leer todavía"):
            st.caption(referencia_carga["detalle"])

    # Y LA LECTURA DE ESOS PERCENTILES, ARRIBA Y NO DENTRO DE LA TABLA. Once candidatos
    # por cuatro clases son 44 celdas: el percentil esta pegado a su conteo desde el
    # 2026-09-03 y aun asi el hallazgo se queda dentro. Mismo caso que el punto de
    # ramificacion. La CONVERGENCIA con el autoconteo no la puede leer ninguna de las dos
    # tablas: salen de barridos distintos.
    destacados_carga = seed_load_highlights(
        stores=almacenes, species=nombre, starts=chosen_starts(seleccion),
    )
    for clave in ("carga", "convergencia", "bien_colocados", "uso"):
        bloque = destacados_carga[clave]
        if bloque["activo"]:
            (st.warning if clave == "convergencia" else st.info)(bloque["texto"])

    if referencia_carga["controles"]:
        st.markdown("**Controles biológicos** — la magnitud, no el percentil")
        _tabla(referencia_carga["controles"], hide_index=True, nombre="controles_de_carga_de_seed.tsv", clave="tb_controles_de_carga_de_seed")

    # ── Todos los sitios elegibles, con UNA COLUMNA POR FRENTE ───────────────────
    # Es la vista que impide que vuelva a pasar lo de `offtarget_seed`: un frente sin
    # columna no se ve, y lo que no se ve no existe. Las columnas se derivan de los
    # frentes que el informe conoce, asi que uno nuevo aparece solo.
    with st.expander(
        f"Todos los sitios elegibles, con una columna por frente — {nombre}",
        expanded=False,
    ):
        clave = f"marcados_{nombre}"
        marcados = st.session_state.get(clave)
        st.caption(
            "La selección de la app viene marcada. Se puede cambiar a mano: los avisos "
            "de abajo se recalculan con lo que esté marcado."
        )
        st.info(TABLE_SCOPE_NOTE)

        # EL BOTON DEL EXPORT VA AQUI: ANTES de la tabla y no debajo. `st.dataframe`
        # pinta en su esquina un icono de descarga que NO es nuestro —baja la vista como
        # `…_export.csv`, sin sello y sin las columnas de frente— y no se puede quitar.
        # Lo unico que queda es que el de verdad se vea primero, y que la nota diga cual
        # es cual: dos botones que se parecen y uno solo visible es como se paso una
        # semana creyendo que fallaba el despliegue.
        entrega = selected_export_file(
            seleccion, species=nombre, tiling=tiling, stores=almacenes,
        )
        st.download_button(
            entrega["etiqueta"],
            data=entrega["datos"],
            file_name=entrega["nombre"],
            mime=entrega["mime"],
            key=f"exp_sel_{nombre}",
            width="stretch",
            type="primary",
        )
        st.caption(entrega["nota"])
        st.caption(EXPORT_VS_ICONO_NOTE)
        # LA SEGUNDA VIA, que este boton no tenia. La exencion que lo tapaba decia que
        # la alternativa era el ZIP de la seccion Descargas — y el ZIP es OTRO
        # `download_button`, o sea exactamente el mecanismo que se cuelga (errata nº 130,
        # sin causa asignada todavia). Una via y su alternativa no pueden compartir el
        # mecanismo que falla: es el corolario que costo tres dias en la errata nº 124.
        _segunda_via(
            entrega["datos"], nombre=entrega["nombre"], clave=f"exp_sel_{nombre}",
        )

        _tabla(
            # LOS ALMACENES VAN AQUI. La capacidad estaba cableada y probada desde
            # hacía días, y ESTA llamada —la única que se ejecuta— no la usaba: la celda
            # de `especificidad` seguía en NOT_RUN con la corrida guardada y en PASS.
            site_table_rows(
                tiling, seleccion, species=nombre, selected=marcados,
                stores=almacenes,
            ),
            hide_index=True, nombre="site_table_rows.tsv", clave="tb_site_table_rows")
        for aviso in selection_warnings(tiling, seleccion, selected=marcados):
            (st.error if aviso["rojo"] else st.warning)(aviso["texto"])

        # RETIRAR UN INMUNE NO ES RETIRAR UNO CUALQUIERA. Su plaza la tiene que ocupar
        # OTRO inmune o la cuota de cuatro baja, y con este 3'UTR la respuesta puede ser
        # que no cabe ninguno — un hecho geométrico que hay que ver ANTES de decidir, no
        # después. La app no elige: emite y ordena por asimetría (`presentation`).
        with st.expander("¿Y si retiro un candidato inmune al APA?", expanded=False):
            elegibles = immune_panel_members(tiling, seleccion)
            if not elegibles:
                st.caption(
                    "En este panel no hay ningún candidato inmune al APA, así que no "
                    "hay ninguna plaza de inmune que sustituir."
                )
            else:
                cual = st.selectbox(
                    "Candidato inmune a retirar", [f["etiqueta"] for f in elegibles],
                    key=f"retirar_inmune_{nombre}",
                )
                plan = immune_replacements(
                    tiling, seleccion,
                    retire=next(f["inicio"] for f in elegibles
                                if f["etiqueta"] == cual),
                )
                (st.warning if not plan["disponibles"] else st.info)(plan["texto"])
                _tabla(
                    plan["disponibles"] or plan["descartados"], hide_index=True, nombre="sustitutos_inmunes.tsv", clave="tb_sustitutos_inmunes")

    # EL INFORME VA EN EL PANEL, con los candidatos y ANTES de cerrar frentes: es lo
    # que vienes a llevarte. Estaba escondido tras «Seguir» —detrás de los frentes y del
    # generador de bloques, lo último que se veía—. Es el MISMO documento que emite el
    # CLI (`informe_documento` + `informe_files`), no uno nuevo: dos documentos para lo
    # mismo divergen, y el que se descarga acaba en una libreta de laboratorio. Lleva el
    # estado de los frentes (PARCIAL/COMPLETO) ya calculado arriba, así que al cerrar uno
    # en el tramo de abajo y repintar, el informe de aquí se actualiza solo.
    st.markdown("**Informe** — parcial o completo, en cualquier momento")
    documento = informe_documento(
        seleccion, tiling, species=nombre,
        # LA FECHA SE DERIVA. Venia de `st.session_state.get("fecha_informe", ...)`, una
        # clave que NADIE escribia nunca, leida ademas en dos sitios con dos valores por
        # defecto DISTINTOS: aqui el literal «sin fecha declarada» —que llega al `.docx`,
        # que es un zip, y `deterministic_zip` rechaza con razon— y en el zip de
        # resultados `"" or today_text()`, que si valia. Generar el informe pasa AHORA,
        # asi que su fecha es hoy y se deriva (errata nº 89).
        generated=today_text(),
        anatomy_source=anatomy_source_label(anat),
        anatomy=anat,
        # LA CONSERVACION LLEGA AL MAPA. Sin ella el carril sale NOT_RUN, y NOT_RUN no
        # es «no hay bloques conservados»: es que nadie ha mirado.
        conservation=conservacion,
        # LOS ALMACENES. Sin ellos las fichas del documento se construian con uno vacio
        # y decia `NOT_RUN` de frentes cerrados — sobre el artefacto que defiende la
        # seleccion. Con proyecto cerrado va `None`, que es la verdad: no hay corridas
        # que leer, y la huella del registro lo dice con 0 corridas.
        stores=almacenes,
    )
    # EL ESTADO, PARTIDO: titular visible (PARCIAL/COMPLETO) + el «qué significa» largo
    # plegado. El estado no se esconde —va en el titular—; lo que baja al expander es la
    # explicación, para que la pantalla se lea de un vistazo. Lo decide `presentation`.
    partes_estado = informe_state_parts(documento)
    (st.warning if partes_estado["parcial"] else st.success)(partes_estado["titular"])
    with st.expander("Qué significa este estado"):
        st.caption(partes_estado["detalle"])
    # EL BOTON SE LLAMA POR LO QUE HACE, no por el nombre del fichero. Los tres se
    # etiquetaban `raton_informe_parcial.docx`, asi que la seccion se leia como una lista
    # de ficheros y se reporto como «no encuentro donde se descarga el informe» con los
    # tres botones delante. La etiqueta la pone `presentation` (regla 6); el nombre del
    # fichero va debajo, que es lo que luego hay que buscar en la carpeta de Descargas.
    entregables = informe_files(documento, stem=nombre)
    for columna, entregable in zip(st.columns(len(entregables)), entregables, strict=True):
        with columna:
            # UN FORMATO ROTO SE QUEDA EN SU COLUMNA. `informe_files` construye los tres
            # por separado, asi que aqui no hay nada que pueda reventar: o hay datos, o
            # hay motivo. El boton roto NO se esconde — seria quitar la unica señal de
            # que algo falla. Ver `presentation.DOWNLOAD_FAILED_NOTE`.
            if entregable["error"]:
                st.error(f"**{entregable['etiqueta']}** — {entregable['error']}")
                st.caption(DOWNLOAD_FAILED_NOTE)
                continue
            st.download_button(
                entregable["etiqueta"],
                data=entregable["datos"],
                file_name=entregable["nombre"],
                mime=entregable["mime"],
                key=f"inf_{nombre}_{entregable['nombre']}",
                width="stretch",
            )
            st.caption(entregable["nombre"])

    # ── AQUI TERMINA EL PRIMER TRAMO (EL PANEL): candidatos + informe. Lo de abajo, tras
    #    «Seguir», es cerrar frentes ──────────────────────────────────────────────
    #
    # La lista de candidatos venia seguida de todo lo demas, asi que se leia como el
    # resultado. No lo es: es la mitad del camino, y la segunda mitad es la que decide
    # cuales sobreviven.
    st.divider()
    st.info(CANDIDATES_ARE_NOT_THE_END)
    if st.button(BUTTON_CONTINUE, type="primary", key=f"seguir_{nombre}"):
        st.session_state[f"tramo2_{nombre}"] = True
    if not st.session_state.get(f"tramo2_{nombre}"):
        return {}

    _tarjetas_de_comprobacion(corrida, nombre, almacenes)

    # (El informe ya se ofreció ARRIBA, en el panel, con los candidatos: es lo que se
    # viene a buscar y no tiene que esperar a cerrar frentes. Ver el bloque del informe
    # al final del primer tramo.)

    # LO GUARDADO SE RELEE. `load_stores` estaba importado y no se llamaba desde ningún
    # sitio: al reabrir un proyecto volvía la selección y **los cuatro frentes salían de
    # nuevo NOT_RUN**, así que la persistencia servía para la mitad de lo que dice servir.
    # Es el mismo patrón que `store.save_*` y que `page_run`, tercera vez en dos días.
    if proyecto is not None:
        st.caption(stored_runs_note(almacenes))
        # EL LOG PUEDE TRAER UNA CORRIDA DOS VECES, y ahora se lee en vez de reventar
        # (errata nº 137). Que se lea obliga a decirlo: un log que se abre en silencio
        # despues de aquello seria el `verify()` que no verificaba.
        repetidas = duplicated_runs_note(almacenes)
        if repetidas["activo"]:
            st.warning(repetidas["texto"])

    _modal_blast(seleccion, nombre, proyecto, tiling)
    # LOS CUATRO RECIBEN EL TILADO. Sin el, `_guardar_corrida` no podia decir cuantos
    # veredictos movia el guardado y los tres de aqui daban un «Guardada» plano — el
    # CERO, que es la señal de que no ha cambiado nada, solo se veia en BLAST.
    _modal_seed(seleccion, nombre, tiling.mature, proyecto, tiling=tiling)
    _modal_offtarget(seleccion, nombre, tiling.mature, utr3, proyecto, tiling=tiling)
    _modal_empalme(
        seleccion, nombre, utr3, cassette_sequence(tiling), proyecto, tiling=tiling,
    )
    # LA CONFIGURACION CON LA QUE SALIO ESTE PANEL. Los controles de la barra lateral
    # son estado de Streamlit y no se restauran al reabrir —eso daria dos fuentes de
    # verdad—, asi que lo que queda es esto: atado a la seleccion que se guarde, para
    # que la app pueda AVISAR cuando el panel de la pantalla deje de corresponder a lo
    # registrado (errata nº 92).
    configuracion = run_configuration(
        config=config, thresholds=umbrales, accessibility=accesibilidad,
        scaffold=scaffold, resources=recursos,
    )
    _guardar_seleccion(
        proyecto, seleccion, nombre, configuracion=configuracion,
    )

    with st.expander(f"Todas las ventanas de {nombre} ({len(tiling.windows)})"):
        _tabla(
            window_rows(tiling, species=nombre, stores=almacenes),
            hide_index=True, nombre="window_rows.tsv", clave="tb_window_rows")

    _panel_controles(seleccion, nombre, tiling, utr3)

    bloques = st.checkbox(
        f"Generar los bloques listos para pedir de {nombre}",
        key=f"bloques_{nombre}",
        help=(
            "Módulo NheI-SacI de 149 nt y cassette MluI-AgeI de 318 pb, con y sin "
            "brazos de homologia, más la hoja de pedido."
        ),
    )
    # LO QUE SE AÑADE A LA DESCARGA aparte del paquete estandar. Existe porque este
    # `return` de emergencia hacia `return ficheros` sobre un nombre QUE NUNCA SE
    # DEFINIA: sin motor de plegado —que es lo normal, ViennaRNA es opcional— marcar la
    # casilla de bloques tumbaba la pagina entera con un NameError en vez de enseñar el
    # «PARA» que el propio codigo habia escrito. El mensaje estaba bien; el camino de
    # salida, no.
    extras: dict[str, str] = {}
    if bloques and has_selection(seleccion):
        # SIN MOTOR DE PLEGADO NO SE EMITE ADN. La pasajera de este modulo se elige
        # plegando, y sin plegado se elegiria con la regla que este proyecto descarto
        # por escrito — y esto se manda a sintetizar. Ver `check_can_emit_dna`.
        try:
            check_can_emit_dna()
        except ShmirDesignError as exc:
            # rule2-ok: frontera de la interfaz. No se emite ADN y se dice por que; el
            # resto de la corrida sigue descargandose.
            st.error(f"**PARA** — {exc}")
        else:
            aviso_vector = vector_note(nombre)
            if not aviso_vector["aplica"]:
                st.error(aviso_vector["texto"])
            else:
                st.caption(aviso_vector["texto"])
            _tabla(
                block_rows(seleccion, scaffold, species=nombre), hide_index=True, nombre="block_rows.tsv", clave="tb_block_rows")
            st.caption(
                "XhoI y EcoRI van DENTRO del módulo, heredadas de SGEP, y en el "
                "plásmido final no son únicas: el clonaje va por NheI/SacI o por "
                "síntesis. `modulo_seguro = no` significa que no se ha confirmado que "
                "la horquilla sobreviva dentro del intrón."
            )

            st.markdown("**Fragmento de síntesis — el intrón completo**")
            casete = cassette_sequence(tiling)
            filas_fragmento = fragment_rows(seleccion, scaffold, cassette=casete)
            if not filas_fragmento:
                st.info(FRAGMENT_NEEDS_CASSETTE)
            else:
                _tabla(filas_fragmento, hide_index=True, nombre="fragmento_de_sintesis.tsv", clave="tb_fragmento_de_sintesis")
                st.caption(
                    "Se pega SOBRE la feature del intrón en SnapGene: el plásmido "
                    "crece lo que crece el intrón, sin digerir ni ensamblar. Los 15 nt "
                    "de cada extremo son para comprobarlos a ojo contra la selección — "
                    "los 5 de exón son iguales en las dos arquitecturas y los 10 de al "
                    "lado no. NheI y SacI salen por defecto: dentro de un fragmento "
                    "sintetizado entero no cortan nada."
                )
            paquete = fragment_bundle(
                seleccion, scaffold, species=nombre, cassette=casete,
                # EL TILADO Y LOS ALMACENES. Sin ellos `candidate_fronts` no se calcula y
                # la hoja de pedido dice «sin_preguntar» para TODOS los candidatos —con
                # las corridas guardadas en el proyecto—. Y esta hoja es lo que va al
                # banco: existe para que un candidato sin BLAST no se cuele en una tanda
                # de once verificados, y sin esto dice lo mismo de los once.
                tiling=tiling, stores=almacenes,
            )
            extras.update(paquete)

            # LA SALIDA VA DONDE ESTA EL BLOQUEO (principio nº 47). Estos dos ficheros
            # solo se podian sacar del ZIP de «Descargas», tres secciones mas abajo y
            # despues de pulsar «Seguir». Aqui es donde se decide que se sintetiza.
            for entrega in fragment_files(paquete):
                st.download_button(
                    entrega["etiqueta"], data=entrega["datos"],
                    file_name=entrega["nombre"], mime="text/plain",
                    key=f"frag_dl_{nombre}_{entrega['nombre']}",
                )
                _segunda_via(
                    entrega["datos"], nombre=entrega["nombre"],
                    clave=f"frag_{nombre}_{entrega['nombre']}",
                )

            # EL ULTIMO ESLABON: entre lo que la app emite y lo que acaba en el vector
            # no habia ninguna comprobacion. Aqui no se GENERA el plasmido —un vector de
            # 5.400 pb ensamblado por codigo es demasiada superficie para un error
            # silencioso—: se comprueba el que se montó a mano, y por SECUENCIA.
            with st.expander("Comprobar el plásmido montado a mano"):
                st.caption(ASSEMBLY_NEEDS_BOTH)
                antes = st.checkbox(
                    "Es el vector RECEPTOR, todavía sin pegar",
                    key=f"antes_{nombre}",
                    help=(
                        "Cambia la pregunta: sobre el receptor se comprueba QUÉ INTRÓN "
                        "lleva y si el fragmento va ahí; sobre el montado, si está "
                        "dentro lo que emitió la app. La primera no se puede hacer "
                        "después — al pegar, el intrón anterior desaparece."
                    ),
                )
                cambio = st.checkbox(
                    "La sustitución CAMBIA de arquitectura de intrón, a propósito",
                    key=f"cambio_{nombre}",
                    disabled=not antes,
                    help=(
                        "Pegar el fragmento de un intrón sobre un plásmido que lleva "
                        "otro es cómo se cambia de arquitectura, así que no es un "
                        "error: es una decisión, y se declara. Sin declararla, una "
                        "sustitución cruzada sale FAIL."
                    ),
                )
                subido = st.file_uploader(
                    "El vector",
                    key=f"montaje_{nombre}",
                    help=(
                        "GenBank, FASTA, secuencia pelada o el `.dna` de SnapGene. No "
                        "se guarda: se lee, se compara y se descarta."
                    ),
                )
                # LA CLAVE SE PIDE AL PAQUETE, NO SE ESCRIBE (errata nº 154). Aqui
                # habia `paquete.get(f"{nombre}_fragmentos.fasta")` con el nombre
                # CIENTIFICO, y las claves las monta `output_stem`, que le quita los
                # espacios: `Mus musculus_…` contra `Mus_musculus_…`. Nunca coincidian,
                # asi que esta comprobacion NUNCA tuvo el fichero emitido y decia siempre
                # que faltaban las dos cosas.
                emitido = fragment_fasta_text(paquete)
                if subido is None or not emitido:
                    st.info(ASSEMBLY_NEEDS_BOTH)
                else:
                    try:
                        informe_montaje = assembly_report(
                            subido.getvalue(), emitido, name=subido.name,
                            before_pasting=antes, architecture_change=cambio,
                        )
                    except ShmirDesignError as exc:
                        # rule2-ok: frontera de la interfaz. No se comprueba nada y se
                        # dice por que; el resto de la pagina sigue funcionando.
                        st.error(f"**PARA** — {exc}")
                    else:
                        st.code(informe_montaje.render(), language="text")

    salida = output_bundle(
        species=nombre,
        tiling=tiling,
        selection=seleccion,
        scaffold=scaffold,
        transcript=transcrito,
        conservation=conservacion,
        blocks=bloques,
        # LOS ALMACENES LLEGAN AL EXPORT DE CANDIDATOS. Sin ellos ese fichero decia
        # MENOS que la pantalla —sin columna de `offtarget_seed` ni de `empalme_sitios`,
        # y con estados de filtro de ventana en vez de veredictos de frente— y es el
        # fichero que VIAJA: se manda por correo y se lee dentro de un año.
        stores=almacenes,
    )
    salida.update(extras)
    return salida



def _tarjetas_de_comprobacion(corrida, nombre: str, almacenes=None) -> None:
    """Una tarjeta por comprobacion, con su color y su estado.

    Sustituye a la lista de «Frentes — y como cerrar los que estan en NOT_RUN», que
    nombraba diez frentes por su nombre interno y pedia al lector que supiera lo que es
    un frente. Las tarjetas se DERIVAN igual que aquella lista —una escrita a mano
    dejaria fuera a la numero once— y el color lo pone `presentation.CARD_STATES`.

    **UNA SOLA FUENTE.** El motivo y la ficha llegaban por `front_help_rows`, calculada
    aparte y **sin los frentes cerrados por el panel**: una tarjeta podia salir en verde
    con la ficha y el motivo del frente ABIERTO al lado. Ahora las trae la propia
    tarjeta, asi que no pueden discrepar — y por eso esta funcion ya no recibe el tilado
    ni la seleccion: los pedia la segunda fuente.
    """
    _cabecera_paso(4, step_plain(5))
    # Las tarjetas se piden UNA vez: pedirlas dos era volver a montar el mismo dato y
    # dejar que las dos copias pudieran discrepar — la barra decia una cosa y las
    # tarjetas de debajo otra.
    tarjetas = front_card_rows(corrida, species=nombre, stores=almacenes)
    progreso = front_progress(tarjetas)
    st.progress(progreso["fraccion"], text=progreso["texto"])

    # LA CUADRÍCULA ES SOLO LO QUE SE PUEDE CERRAR AQUÍ. La bandera la pone la ficha de
    # cada frente (`se_cierra_en`) y la trae la tarjeta: la página no nombra ninguno, así
    # que un segundo frente de banco saldría aparte sin tocar esto.
    de_aqui = [t for t in tarjetas if t["cierra_aqui"]]
    del_banco = [t for t in tarjetas if not t["cierra_aqui"]]

    columnas = st.columns(2)
    for indice, tarjeta in enumerate(de_aqui):
        with columnas[indice % 2]:
            with st.container(border=True):
                _tarjeta_de_frente(tarjeta)

    for tarjeta in del_banco:
        # FUERA DE LA CUADRÍCULA, a lo ancho y con su propio encabezado. En la rejilla,
        # con el mismo aspecto y el mismo «Cómo se hace», se lee como una comprobación
        # pendiente más — y de ahí a concluir que sobra hay un paso.
        st.markdown("---")
        st.warning(f"**{tarjeta['titulo']}** — {tarjeta['encabezado']}")
        with st.container(border=True):
            _tarjeta_de_frente(tarjeta)


def _tarjeta_de_frente(tarjeta) -> None:
    """El cuerpo de una tarjeta. Lo que va delante depende del ESTADO, no del sitio."""
    st.markdown(f":{tarjeta['color']}[●] **{tarjeta['titulo']}**")
    st.caption(tarjeta["en_cristiano"])
    if tarjeta["por_que_aparte"]:
        st.caption(tarjeta["por_que_aparte"])
    # EN UN FRENTE CERRADO, LO PRIMERO ES EL RESULTADO. Iba dentro del desplegable, al
    # lado de las instrucciones para conseguir un fichero que ya está: un frente abierto
    # y uno cerrado no pueden enseñar lo mismo en el mismo sitio.
    if tarjeta["resultado"]:
        st.success(tarjeta["resultado"])
    # LA COBERTURA PARCIAL SE VE. Un frente con corrida para 6 de 10 candidatos salia
    # identico a uno que nadie ha tocado, y quien acababa de subir una corrida de horas
    # concluia que la app no la habia recogido. Errata nº 54.
    if tarjeta["avance"]:
        st.warning(tarjeta["avance"])
    if not tarjeta["resultado"]:
        st.caption(tarjeta["motivo"])
    # El título lo pone `presentation`: «cómo se consigue» sobre un frente cerrado manda
    # a hacer algo ya hecho.
    with st.expander(tarjeta["ficha_titulo"]):
        st.code(tarjeta["ficha_texto"], language=None)
        st.link_button(
            f"↗ {tarjeta['fuente']}",
            tarjeta["url"],
            disabled=not link_usable(tarjeta["url"]),
        )


def _panel_proyecto(especie: str, secuencia: str, anat, *, retomado=None,
                    pendiente: str = ""):
    """El proyecto: crear uno nuevo, abrir el de antes, o enseñar el ya retomado.

    Sin esto, los cuatro modales calculaban, pintaban y **al cerrar la pestaña no quedaba
    nada**: la capa de persistencia estaba entera y nadie escribía en ella. Un veredicto
    tiene que sobrevivir a la app que lo escribió.

    **CON UN PROYECTO RETOMADO NO SE PREGUNTA NADA.** La pregunta «¿en qué proyecto guardo
    esto?» ya la contestó el paso 0, y volver a hacerla aquí abajo permite dar dos
    respuestas distintas a la misma pregunta sin que nadie decida cuál manda. Se reportó
    con captura: se abría `Intento_17` arriba y la barra lateral seguía diciendo «Sin
    proyecto, lo que calculen los modales se pierde al cerrar la pestaña» — y con la
    casilla sin marcar el almacén no se abría, así que las corridas que ese proyecto SÍ
    tenía guardadas desaparecían de la tabla, de las tarjetas y del semáforo. Dos
    síntomas y una causa.

    Es la misma razón por la que se quitó la casilla global «Usar los de
    `data/reference/`»: una opción cuyo único efecto posible es dejarlo todo en NOT_RUN
    sin decir por qué no es una opción, es una trampa.

    La página no decide nada: `presentation` crea, abre, lista y comprueba el md5.
    """
    # Las claves llevan la ESPECIE: `main()` llama a este panel una vez por especie, y
    # con dos, Streamlit aborta la página entera con `StreamlitDuplicateElementKey` —
    # que el `except` de `main()` no captura, porque no es un error nuestro.
    st.sidebar.header(f"Proyecto — {especie}")
    raiz = projects_root()
    catalogo = project_options(raiz)

    if retomado is None and pendiente:
        # ELEGIDO ARRIBA Y SIN ENTRADA. La pregunta «¿en qué proyecto guardo esto?» ya
        # está contestada en el paso 0, así que aquí no se vuelve a hacer — misma razón
        # que con un proyecto retomado. Lo que falta es la secuencia, y ahora la hay:
        # `project_open` la recibe y, si su md5 es el que el proyecto declara, la
        # escribe (errata nº 80). Ése es el paso que el aviso nombraba y que la app no
        # daba (errata nº 83).
        elegido = pendiente
        st.sidebar.info(PROJECT_PENDING_NOTE)
    elif retomado is None:
        if st.sidebar.checkbox(
            # EL NOMBRE SALE DE `presentation`: el aviso del proyecto sin entrada manda
            # aquí por su nombre, y dos textos que lo escriben por su cuenta se
            # desincronizan sin dar ningún error.
            PROJECT_SAVE_TOGGLE,
            key=f"pr_activo_{especie}",
            help="Las corridas de los modales y la selección quedan en un log de texto "
                 "que se lee con `cat` y sobrevive a cerrar la pestaña.",
        ) is False:
            # Y se OLVIDA lo recordado: volver a marcar la casilla no puede reabrir solo
            # un proyecto que se cerró a proposito.
            plan = project_target(
                active=False, chosen="", new_name="", date="", clicked=False,
                remembered=st.session_state.get(f"pr_abierto_{especie}", ""),
            )
            st.session_state[f"pr_abierto_{especie}"] = plan["recordar"]
            st.sidebar.caption(plan["aviso"])
            return None

        opciones = [PROJECT_NEW_OPTION] + catalogo["slugs"]
        elegido = st.sidebar.selectbox(
            "Proyecto", opciones, key=f"pr_slug_{especie}",
            # La etiqueta —nombre, registros y ULTIMA ACTIVIDAD— la monta `presentation`:
            # decidir que se enseña de cada proyecto es una decision, no pintar (regla 6).
            format_func=lambda s: catalogo["etiquetas"].get(s, s),
        )
    else:
        elegido = retomado["slug"]
        st.sidebar.success(PROJECT_RESUMED_NOTE)

    # LA FECHA SALE DE UN CALENDARIO, con hoy puesto. Tecleada se equivoca en silencio
    # —`2026-09-02` y `2026-09-20` se parecen— y ante un `run_id` repetido la tentacion
    # era cambiarla para que entrara (errata nº 48). El formato lo pone `date_text`.
    fecha = date_text(
        st.sidebar.date_input(
            "Fecha", value="today", key=f"pr_fecha_{especie}", format="YYYY-MM-DD",
            help=DATE_PICKER_NOTE,
        )
    )
    # LA GESTION VA AQUI, ANTES DE ABRIR NADA, y no es colocacion: `project_open`
    # comprueba el md5 de la secuencia, asi que un proyecto de OTRA entrada NO se puede
    # abrir — y si borrar colgara de tenerlo abierto, ese proyecto no se podria borrar
    # nunca. Que es justo el que sobra.
    _gestionar_proyectos(especie, raiz, catalogo, fecha)

    if retomado is None:
        # LOS WIDGETS SE PINTAN SIEMPRE Y LA DECISION SE TOMA DESPUES. Antes el botón de
        # crear estaba dentro de un `if` que devolvía `None`, y un botón de Streamlit vale
        # `True` UN SOLO rerun: al escribir en cualquier campo, el proyecto desaparecía.
        # Ver `WHY_THE_PROJECT_IS_REMEMBERED` y errata nº 42.
        nombre_nuevo = ""
        pulsado = False
        if elegido == PROJECT_NEW_OPTION:
            nombre_nuevo = st.sidebar.text_input(
                "Nombre del proyecto nuevo", "", key=f"pr_nuevo_{especie}"
            )
            pulsado = st.sidebar.button("Crear proyecto", key=f"pr_crear_{especie}")

        clave_abierto = f"pr_abierto_{especie}"
        plan = project_target(
            active=True, chosen=elegido, new_name=nombre_nuevo, date=fecha,
            clicked=pulsado, remembered=st.session_state.get(clave_abierto, ""),
        )
        # Se recuerda el SLUG, no el almacén: `WHY_THE_SLUG_AND_NOT_THE_STORE`.
        st.session_state[clave_abierto] = plan["recordar"]
        if plan["accion"] == "ninguna":
            st.sidebar.caption(plan["aviso"])
            return None
    else:
        # Retomado: no hay nada que decidir. Se ABRE, con el mismo guardia de md5 que el
        # camino normal — el proyecto se reabre en CADA rerun, que es lo que hace que la
        # comprobación siga corriendo y no se quede en la primera vez (principio nº 14).
        plan = {"accion": "abrir", "slug": elegido}

    try:
        if plan["accion"] == "crear":
            payload, fuente = anatomy_payload(anat)
            almacen = project_create(
                raiz, slug=plan["slug"], date=fecha, sequence=secuencia, species=especie,
                anatomy=payload, anatomy_source=fuente,
            )
        else:
            # El md5 se comprueba: seguir apuntando corridas de OTRA secuencia en este
            # log lo dejaría coherente de forma y nada lo delataría. Y se comprueba en
            # CADA rerun, que es por lo que se recuerda el slug y no el almacén.
            # LA SECUENCIA VIAJA, y no es para comprobar —eso ya lo hace `expect_md5`—
            # sino para RELLENAR la de un proyecto de antes de que se guardara. Es el
            # único sitio de la app donde hay a la vez un proyecto viejo y su entrada
            # delante, así que si no se pasa aquí la migración no corre nunca: un aviso
            # que dice «súbela como siempre» y deja el proyecto igual sale otra vez
            # mañana. Sexta vez de la familia de `page_run` — la capacidad escrita y sin
            # llamador en el camino de verdad.
            almacen = project_open(
                raiz, plan["slug"], expect_md5=sequence_md5(secuencia),
                sequence=secuencia,
            )
    except (ShmirDesignError, ValueError, OSError) as exc:
        # rule2-ok: frontera de la interfaz. El fallo se enseña entero.
        st.sidebar.error(f"**PARA** — {exc}")
        return None

    cartel = project_banner(almacen)
    st.sidebar.success(cartel["titulo"])
    if not cartel["fiable"]:
        st.sidebar.warning(cartel["aviso"])
    with st.sidebar.expander("Historial"):
        for fila in project_rows(almacen):
            st.write(f"{fila['n']}. `{fila['tipo']}` {fila['fecha']} — {fila['resumen']}")

    # ¿Siguen valiendo? Se DERIVA comparando el md5 que cada corrida guardó con el del
    # fichero de hoy. La página no compara nada: pide las filas ya resueltas.
    filas = obsolete_rows(almacen, directory=reference_dir())
    caducadas = [f for f in filas if f["estado"] is FilterState.OBSOLETO]
    if caducadas:
        st.sidebar.error(
            f"**{len(caducadas)} corrida(s) OBSOLETA(s)** — un fichero que consumieron "
            f"ha cambiado debajo."
        )
    if filas:
        with st.sidebar.expander("¿Siguen valiendo las corridas guardadas?"):
            st.caption(OBSOLETO_NOTE)
            for fila in filas:
                st.write(f"`{fila['tipo']}` {fila['fecha']} — **{fila['estado']}**")
                for motivo in fila["motivos"]:
                    st.caption(f"  {motivo}")

    return almacen


def _gestionar_proyectos(especie: str, raiz, catalogo, fecha: str) -> None:
    """Renombrar, descargar y borrar. Va DEBAJO del proyecto abierto, no encima.

    Borrar es lo único de la app que destruye un registro, así que no comparte sitio con
    los controles de uso diario: se entra a propósito.
    """
    with st.sidebar.expander("Gestionar proyectos"):
        # LA RUTA, SIEMPRE. Aqui es donde se guarda, asi que es donde mas cuesta no
        # saber en que directorio se esta escribiendo (errata nº 152).
        sitio = projects_location()
        (st.warning if sitio["avisa"] else st.caption)(sitio["texto"])
        if not catalogo["filas"]:
            return
        for fila in catalogo["filas"]:
            slug = str(fila["slug"])
            if fila.get("ilegible"):
                # Un roto no tiene etiqueta —ni corridas, ni fecha— y pedirsela al
                # diccionario era un `KeyError` que tumbaba la barra entera. Sale con su
                # motivo y sin controles: no se puede renombrar ni exportar lo que no se
                # ha podido leer, y ofrecerlo seria ofrecer lo que no se puede hacer.
                st.error(f"**{slug}** no se ha podido leer — {fila['motivo']}")
                st.divider()
                continue
            st.markdown(f"**{catalogo['etiquetas'][slug]}**")
            nuevo = st.text_input(
                "Nombre", value=str(fila["nombre"]), key=f"pr_nom_{especie}_{slug}",
                help="Cambia el nombre VISIBLE. La carpeta sigue llamándose igual, y el "
                     "cambio queda apuntado en el log del proyecto.",
            )
            columnas = st.columns([2, 2, 2])
            with columnas[0]:
                if st.button("Renombrar", key=f"pr_ren_{especie}_{slug}"):
                    try:
                        hecho = project_rename(
                            project_open(raiz, slug), nuevo, date=fecha
                        )
                    except (ShmirDesignError, ValueError, OSError) as exc:
                        # rule2-ok: frontera de la interfaz. Nada cambia y se dice.
                        st.error(f"**PARA** — {exc}")
                    else:
                        st.success(hecho["texto"])
                        st.rerun()
            with columnas[1]:
                try:
                    registro = project_export(raiz, slug)
                    st.download_button(
                        "Descargar", data=registro,
                        file_name=f"{slug}.txt", key=f"pr_dl_{especie}_{slug}",
                        width="stretch",
                    )
                    # SEGUNDA VIA. Era la unica, y su exencion alegaba el ZIP de la copia
                    # de seguridad — que es otro `download_button`, o sea el mecanismo que
                    # se cuelga (errata nº 140, el mismo defecto que en `bloque_especie`).
                    _segunda_via(
                        registro, nombre=f"{slug}.txt", clave=f"pr_{especie}_{slug}",
                    )
                except (ShmirDesignError, OSError) as exc:
                    # rule2-ok: frontera de la interfaz.
                    st.error(f"{exc}")
            with columnas[2]:
                borrar = st.toggle("Borrar", key=f"pr_del_{especie}_{slug}")
            if borrar:
                # EL PLAN, ANTES. Un proyecto vacío y uno con doce corridas no pueden
                # sonar igual, y lo que se va no se puede volver a calcular aquí.
                plan = project_delete_plan(raiz, slug)
                (st.info if plan["vacio"] else st.error)(plan["texto"])
                if st.button(f"Confirmar borrado de {slug}", key=f"pr_okdel_{especie}_{slug}"):
                    try:
                        ido = project_delete(raiz, slug)
                    except (ShmirDesignError, OSError) as exc:
                        # rule2-ok: no se ha borrado y se dice por qué.
                        st.error(f"**NO se borró** — {exc}")
                    else:
                        # Si era el que estaba abierto, se OLVIDA: dejarlo recordado
                        # haría que el siguiente repintado intentara abrir algo que ya
                        # no está y enseñara un error donde hubo un borrado correcto.
                        if st.session_state.get(f"pr_abierto_{especie}") == slug:
                            st.session_state[f"pr_abierto_{especie}"] = ""
                        st.warning(ido)
                        st.rerun()
            st.divider()



def _segunda_via(texto: str, *, nombre: str, clave: str) -> None:
    """El MISMO contenido por una vía que NO usa la descarga del navegador.

    **Por qué existe y por qué no es un parche.** El 2026-09-06 la descarga del FASTA de
    construcciones se quedó colgada en producción y el frente de empalme quedó bloqueado:
    sin ese fichero no se puede correr SpliceAI. La causa **no está determinada** — el
    contenido es determinista y la descarga, reproducida con un navegador de verdad por
    el proxy real del hub, baja entera (ver la errata nº 130)—. Lo que sí se puede
    afirmar es que había UNA sola vía para sacar el fichero, y que cuando esa vía falla no
    queda ninguna.

    Es el principio nº 47: la salida tiene que estar donde está el bloqueo. Y su
    corolario, que costó tres días: una vía y su alternativa no pueden compartir el
    mecanismo que falla. Ninguna de las dos de aquí comparte nada con
    `st.download_button`.

    **Son DOS y ninguna sustituye a la otra.** El bloque copiable entrega un PEGADO —y
    con 1,2 MB de FASTA eso no es una salida real—; el enlace entrega un FICHERO, que
    es lo que hace falta para SpliceAI o para el proveedor.

    **Por qué el enlace no es «otro botón de descarga»** (2026-09-08, errata nº 130):
    medido en el `bundle` de Streamlit 1.62.0, el botón de descarga y el icono de la
    tabla acaban los dos en una pulsación SINTÉTICA sobre un `<a download>`; esto es un
    enlace normal a un `text/plain` que el navegador PINTA, pulsado por una persona. Ver
    `segunda_via.WHY_A_SECOND_ROUTE`.

    Si publicar falla, **se dice y no se tumba nada**: esta función es la alternativa, y
    una alternativa que aborta se lleva por delante la vía que venía a cubrir (errata
    nº 137).
    """
    try:
        entrega = segunda_via.publish(
            nombre, texto,
            directory=segunda_via.static_dir(__file__),
            base_path=segunda_via.mount_prefix(
                config.get_option("server.baseUrlPath")
            ),
            # PINTADO en una pestaña, que es lo que esta via promete y lo que esta
            # MEDIDO desde el 2026-09-08. La descarga es el otro modo, y la usa el
            # boton morado de `_botones_de_tabla`.
            inline=True,
        )
    except (ShmirDesignError, OSError) as exc:
        # rule2-ok: frontera de la interfaz. El motivo entero, sin degradar, y queda el
        # bloque copiable de abajo.
        entrega = None
        st.caption(f"No se pudo preparar la pestaña: {exc}")
    if entrega is not None:
        # Pasa por `link_usable` como los otros dos, sin excepcion declarada: hoy
        # `publish` construye siempre una ruta que empieza por «/», asi que la
        # comprobacion no muerde — y una excepcion escrita es una HIPOTESIS sobre codigo
        # que puede cambiar (errata nº 133). Si algun dia no cuadrara, el boton sale
        # desactivado y la direccion de abajo sigue estando para copiarla.
        st.link_button(
            f"Abrir «{entrega['guardar_como']}» en una pestaña",
            entrega["url"],
            disabled=not link_usable(entrega["url"]),
        )
        st.caption(
            f"Se abre como texto, {entrega['bytes']:,} bytes: guárdalo desde ahí con el "
            f"nombre `{entrega['guardar_como']}`. No pasa por la descarga del navegador."
        )
        # LA URL, A LA VISTA Y COPIABLE — tercera vía, y la OBSERVACIÓN que falta.
        # Si el enlace no hace nada al pulsarlo, pegarla en la barra de direcciones no
        # comparte NADA con el botón (errata nº 124, su corolario): ni la maquinaria de
        # descarga del navegador ni la pulsación sobre un ancla. Y lo que se vea al
        # pegarla es lo único que separa los dos casos de la errata nº 130, que sigue SIN
        # CAUSA ASIGNADA: si la página aparece, lo que falla es el enlace; si sale un
        # error, lo que falla es la ruta — y entonces el error DICE cuál.
        with st.expander("Si el enlace no hace nada: la dirección, para pegarla"):
            st.caption(
                "Pégala en la barra de direcciones de una pestaña nueva. No pasa por el "
                "botón ni por el gestor de descargas, así que lo que salga aquí dice "
                "dónde está el problema: si se ve el fichero, lo que falla es el enlace; "
                "si sale un error, es la ruta y el error lo nombra."
            )
            st.code(entrega["url"], language=None)
    with st.expander(f"O copia el contenido de `{nombre}`"):
        st.caption(
            f"El mismo contenido que el botón, {len(texto.encode('utf-8')):,} bytes. "
            f"Pégalo en un fichero llamado `{nombre}`. El botón de copiar está arriba a "
            f"la derecha del bloque."
        )
        st.code(texto, language=None)


#: ALTO del bloque de los dos botones, en pixeles. `components.html` NO se ajusta al
#: contenido: sin alto declarado corta el aviso de «copiada» y el usuario ve un boton que
#: no dice nada. Se declara con sitio para las dos lineas.
_ALTO_BOTONES = 96


def _botones_de_tabla(accion) -> None:
    """Los DOS botones de una tabla: descargar (morado) y copiar (naranja).

    **Van en un `components.html` y no en `st.button`**, y no es una preferencia: los dos
    tienen que hacer algo EN EL NAVEGADOR —una navegacion a un fichero y una escritura en
    el portapapeles— y un `st.button` da una vuelta al servidor y repinta la pagina. Con
    ese rodeo, el de copiar no podria escribir en el portapapeles: el navegador solo lo
    permite dentro del gesto del usuario, y para entonces ese gesto ya termino.

    **MEDIDO en Chromium por el proxy del hub, no supuesto** (2026-09-10): el iframe de
    `components` lleva `allow-scripts allow-same-origin allow-downloads` en el `sandbox` y
    `clipboard-write` en el `allow`, asi que `navigator.clipboard.writeText` funciona
    desde dentro con un clic de verdad. Con el documento sin foco falla —y ese es un
    artefacto de la automatizacion, no del usuario—, asi que ademas hay respaldo con
    `execCommand` y, si los dos fallan, se DICE: un boton que copia y no lo dice es
    indistinguible de uno que no hace nada.

    **El de descargar NO comparte mecanismo con los dos que no bajan nada.** Aquellos
    terminan en una pulsacion SINTETICA sobre un `<a download>`; este es un enlace normal
    a un fichero que ya esta en disco, pulsado por una persona, servido con su extension
    real para que el navegador lo descargue. Ver `segunda_via` y la errata nº 130.

    Si publicar falla, **el de copiar sigue estando**: una alternativa que se lleva por
    delante a la otra no es una alternativa (errata nº 137).
    """
    import json as _json  # noqa: PLC0415

    # SIN GUION BAJO DELANTE, y no es estilo: `test_orden_del_modulo` exige que
    # toda llamada `_algo(...)` de la pagina apunte a una funcion del modulo, y un
    # alias privado de un import parece un ayudante que no existe. El guardia hizo
    # lo que debe; lo que estaba mal era el nombre.
    from streamlit.components.v1 import html as bloque_html  # noqa: PLC0415

    texto = str(accion["tsv"])
    descargar = accion["botones"]["descargar"]
    copiar = accion["botones"]["copiar"]
    try:
        entrega = segunda_via.publish(
            str(accion["nombre"]), texto,
            directory=segunda_via.static_dir(__file__),
            base_path=segunda_via.mount_prefix(
                config.get_option("server.baseUrlPath")
            ),
            # DESCARGA, no pintado: es lo que el boton promete.
            inline=False,
        )
    except (ShmirDesignError, OSError) as exc:
        # rule2-ok: frontera de la interfaz. El motivo entero y queda el de copiar.
        entrega = None
        st.caption(f"No se pudo preparar la descarga: {exc}")

    url = _json.dumps(entrega["url"] if entrega else "")
    bloque_html(
        f"""
        <style>
          .sd-b {{ font: 600 15px/1.2 system-ui, sans-serif; color: #fff;
                   border: 0; border-radius: 8px; padding: .62rem 1.15rem;
                   cursor: pointer; text-decoration: none; display: inline-block; }}
          .sd-b:hover {{ filter: brightness(1.12); }}
          .sd-fila {{ display: flex; gap: .6rem; align-items: center;
                      flex-wrap: wrap; margin: .1rem 0 .35rem; }}
          .sd-eco {{ font: 13px system-ui, sans-serif; color: {PAGE_COLORS['texto']};
                     min-height: 1.2em; }}
        </style>
        <div class="sd-fila">
          {(
            f'<a class="sd-b" style="background:{descargar["color"]}" '
            f'href={url} target="_blank" rel="noopener">{descargar["rotulo"]}</a>'
          ) if entrega else ''}
          <button class="sd-b" style="background:{copiar['color']}"
                  id="c">{copiar['rotulo']}</button>
        </div>
        <div class="sd-eco" id="eco">{accion['filas']:,} fila(s) · {accion['bytes']:,} bytes</div>
        <script>
          const TSV = {_json.dumps(texto)};
          const HECHO = {_json.dumps(TABLE_COPY_FEEDBACK["hecho"].format(filas=accion["filas"]))};
          const FALLO = {_json.dumps(TABLE_COPY_FEEDBACK["fallo"])};
          const eco = document.getElementById('eco');
          document.getElementById('c').addEventListener('click', async () => {{
            try {{
              await navigator.clipboard.writeText(TSV);
              eco.textContent = HECHO;
            }} catch (e) {{
              const ta = document.createElement('textarea');
              ta.value = TSV; ta.style.position = 'fixed'; ta.style.opacity = '0';
              document.body.appendChild(ta); ta.select();
              const ok = document.execCommand('copy');
              ta.remove();
              eco.textContent = ok ? HECHO : FALLO.replace('{{motivo}}', e.message);
            }}
          }});
        </script>
        """,
        height=_ALTO_BOTONES,
    )


def _tabla(filas, *, nombre: str, clave: str, **kwargs) -> None:
    """Pinta UNA tabla y deja su salida al lado. Es el ÚNICO sitio que llama a
    `st.dataframe`.

    **Por qué un pintor único y no un arreglo por tabla** (2026-09-09). Reportado: «el
    botón de descarga de las tablas no descarga». Ese icono de la esquina **no es
    nuestro**: lo pinta Streamlit y genera el CSV en el navegador, así que acaba en la
    misma maquinaria de descarga que la errata nº 130 dejó SIN CAUSA ASIGNADA. No lo
    podemos arreglar — es código de terceros que nosotros servimos (principio nº 59).

    Lo que sí podemos es que no sea la ÚNICA vía. Y eso no se hace tabla por tabla: eran
    **26 tablas en 6 funciones** y `_segunda_via` se llamaba 5 veces, todas para ficheros
    enteros. Un arreglo repetido a mano es una costumbre, no un mecanismo (principio
    nº 31), así que la salida va DONDE SE PINTA y una tabla nueva la trae por
    construcción.

    La conversión a TSV vive en `presentation.table_tsv`, no aquí (regla 6): decide qué
    columnas salen y cómo se neutraliza un tabulador dentro de una celda, y eso sin test
    es una decisión sin red.

    Una tabla VACÍA se pinta y no ofrece salida: no hay nada que llevarse, y un enlace a
    un fichero vacío se lee como una descarga hecha.
    """
    # Los vacíos de una columna numérica llegan como `None` y no como `""`, que es lo que
    # convertía la columna entera en texto y ordenaba el puesto 11 entre el 1 y el 2. Lo
    # decide `presentation.table_cells` (regla 6), aquí sólo se aplica — y se aplica a las
    # DOS salidas, la pintada y la que se lleva, porque tienen que decir lo mismo.
    filas = table_cells(filas)
    # Y las columnas ENTERAS se declaran `Int64` —el dtype nullable—, que es lo único que
    # tiene a la vez entero y hueco: sin él, el puesto 1 se pinta `1.0`. QUÉ columnas lo
    # decide `presentation.integer_columns` (regla 6); aquí sólo se aplica. pandas está
    # autorizado SÓLO para esto: ver `docs/dependencias-autorizadas.md`.
    enteras = integer_columns(filas)
    tabla = filas
    if enteras:
        import pandas as pd  # noqa: PLC0415

        # `"Int64"` con mayúscula es el dtype NULLABLE de pandas; `"int64"` en minúscula
        # es el de numpy y NO admite huecos — con un `None` dentro aborta. Un carácter.
        tabla = pd.DataFrame(filas).astype({c: "Int64" for c in enteras})
    # UNA sola llamada, no una por rama: el guardia que exige un pintor único saltó con
    # dos, y tenía razón — dos llamadas es por donde una de ellas se queda sin el
    # tratamiento que la otra sí recibe.
    st.dataframe(tabla, **kwargs)
    # Los dos botones de la tabla (diseñar / llevársela) los calcula
    # `presentation.table_actions` (regla 6): la vista no calcula. Trae el TSV ya montado
    # sobre las MISMAS filas ya tratadas, así la salida dice lo mismo que lo pintado.
    accion = table_actions(filas, nombre=nombre)
    if accion["vacia"]:
        return
    _botones_de_tabla(accion)
    with st.expander(f"Otras formas de llevarse esta tabla ({nombre})"):
        st.caption(TABLE_ICON_NOTE)
        _segunda_via(str(accion["tsv"]), nombre=nombre, clave=clave)


def _descargar_todo(directorio) -> None:
    """La copia de seguridad ENTERA en un zip: depósito, manifiesto y proyectos.

    **Por qué es un botón y no una tarea de disciplina**: el volumen es la única copia de
    todo lo que pone un frente en verde —esos ficheros no van en git— y con él se iría el
    manifiesto de trabajo, que es donde están el md5, la fecha, el origen y el ensamblaje
    de cada uno. O sea, la procedencia. Antes había que bajar ocho cosas de una en una y
    el manifiesto no tenía botón propio.

    **El zip se monta al PULSAR, no al pintar.** `st.download_button` necesita los datos
    ya hechos, así que ponerlo directo significaría comprimir 84 MB en cada repintado de
    la página. Se prepara con un botón y el resultado sobrevive al rerun.
    """
    st.markdown("**Copia de seguridad**")
    st.caption(WHY_A_BACKUP_BUTTON)
    try:
        inventario = backup_inventory(directory=directorio, projects=projects_root())
    except (ShmirDesignError, OSError) as exc:
        # rule2-ok: frontera de la interfaz. El motivo entero, sin degradar.
        st.error(f"{exc}")
        return
    st.caption(inventario["texto"])

    ranura = "copia_lista"
    if st.button("Preparar la copia", key="bk_prep"):
        with st.spinner("Comprimiendo…"):
            try:
                st.session_state[ranura] = build_backup(
                    directory=directorio, projects=projects_root(),
                    date=today_text(),
                )
            except (ShmirDesignError, OSError) as exc:
                # rule2-ok: no se entrega media copia y se dice por qué.
                st.session_state.pop(ranura, None)
                st.error(f"**NO se hizo la copia** — {exc}")
    copia = st.session_state.get(ranura)
    if copia is not None:
        st.success(copia["texto"])
        st.download_button(
            DOWNLOAD_BUTTON_BACKUP, data=copia["datos"],
            file_name=copia["nombre"], mime="application/zip", key="bk_dl",
        )


def _declarar_procedencia(fila, directorio) -> None:
    """Completar la procedencia de un fichero que YA está, sin volver a subirlo.

    **Reportado (2026-09-04)**: `transcriptoma_3utr.fa` entró antes de que su frente
    exigiera las cuatro columnas de tabla, así que está, es válido, y el modal aborta.
    La única salida que ofrecía la app era reemplazarlo: decenas de MB por cuatro
    metadatos.

    La página no decide nada: `fila["falta_procedencia"]` dice qué falta,
    `fila["procedencia_pedida"]` con qué texto se pide, y `presentation.declare_provenance`
    escribe — comprobando que el fichero de disco siga siendo el que su línea registra.
    """
    faltan = fila.get("falta_procedencia") or []
    if not faltan:
        return
    with st.expander(f"Completar la procedencia de {fila['nombre']} ({len(faltan)})",
                     expanded=True):
        st.warning(PROVENANCE_MISSING_NOTE.format(faltan=", ".join(faltan)))
        valores = _casillas_de_procedencia(fila, prefijo="g_dp")
        if not st.button("Declarar la procedencia", key=f"g_decl_{fila['nombre']}"):
            return
        try:
            hecho = declare_provenance(
                directorio, filename=fila["nombre"], species=fila["especie"], **valores
            )
        except (ShmirDesignError, ValueError, OSError) as exc:
            # rule2-ok: frontera de la interfaz. No se ha escrito nada y se dice.
            st.error(f"**PARA** — {exc}")
            return
        st.success(hecho["texto"])
        st.rerun()


def _fila_presente(fila, directorio) -> None:
    """Las CUATRO acciones de un fichero que está. Ninguna escondida tras un menú."""
    nombre = fila["nombre"]
    _declarar_procedencia(fila, directorio)
    botones = st.columns(4)
    with botones[0]:
        ver = st.button("Ver", key=f"g_ver_{nombre}", width="stretch")
    with botones[1]:
        cambiar = st.toggle("Reemplazar", key=f"g_rep_{nombre}")
    with botones[2]:
        quitar = st.toggle("Borrar", key=f"g_del_{nombre}")
    with botones[3]:
        try:
            st.download_button(
                "Descargar", data=reference_download(nombre, directory=directorio),
                file_name=nombre, key=f"g_dl_{nombre}", width="stretch",
            )
        except ShmirDesignError as exc:
            # rule2-ok: frontera de la interfaz. El motivo entero, sin degradado.
            st.error(f"{exc}")

    if ver:
        vista = reference_preview(nombre, directory=directorio)
        st.caption(vista["cabecera"])
        st.code(vista["texto"])

    if cambiar:
        subido = st.file_uploader(
            f"Fichero nuevo para {nombre}", type=fila["extensiones"],
            key=f"g_up_{nombre}",
        )
        if subido is not None:
            plan = reference_replace_plan(
                nombre, directory=directorio, payload=subido.getvalue(),
                species=fila["especie"],
            )
            (st.warning if plan["invalida"] else st.info)(plan["texto"])
            fecha = date_text(
                st.date_input(
                    "Fecha de descarga", value=None, key=f"g_fecha_{nombre}",
                    format="YYYY-MM-DD",
                    help="El día que se descargó el fichero nuevo, no el de hoy.",
                )
            )
            origen = st.text_input("De dónde salió", "", key=f"g_org_{nombre}")
            # El reemplazo las pide IGUAL: el fichero nuevo puede venir de otra tabla o
            # de otra fecha, y heredar la procedencia del anterior seria declarar una
            # procedencia que nadie ha comprobado.
            procedencia = _casillas_de_procedencia(fila, prefijo="g_rp")
            if st.button(f"Confirmar reemplazo de {nombre}", key=f"g_ok_{nombre}"):
                try:
                    hecho = accept_reference_upload(
                        fila["especie"], directory=directorio, filename=nombre,
                        payload=subido.getvalue(), date=fecha,
                        origin=origen or "reemplazado por la interfaz",
                        **procedencia,
                    )
                except (ShmirDesignError, ValueError, OSError) as exc:
                    # rule2-ok: no se ha escrito nada y el motivo se enseña entero.
                    st.error(f"**RECHAZADO** — {exc}")
                else:
                    st.success(hecho["texto"])
                    st.rerun()

    if quitar:
        plan = reference_delete_plan(
            nombre, directory=directorio, species=fila["especie"]
        )
        st.warning(plan["texto"])
        if st.button(f"Confirmar borrado de {nombre}", key=f"g_okdel_{nombre}"):
            try:
                ido = reference_delete(nombre, directory=directorio)
            except (ShmirDesignError, OSError) as exc:
                # rule2-ok: frontera de la interfaz.
                st.error(f"**NO se borró** — {exc}")
            else:
                st.warning(ido)
                st.rerun()


def _casillas_de_procedencia(fila, *, prefijo: str) -> dict[str, str]:
    """Las casillas que este fichero exige para poder entrar, si exige alguna.

    CUALES son y como se llaman lo decide `presentation`/`gestor` (regla 6): aqui solo
    se pintan. Se piden UNA VEZ, al subir el fichero — son procedencia del FICHERO, no
    de una corrida, asi que el modal que las usa las lee luego del manifiesto en vez de
    volver a preguntarlas.
    """
    campos = fila.get("procedencia_pedida") or []
    if not campos:
        return {}
    st.caption(
        "Procedencia de la tabla — obligatoria: sin ella el fichero no entra al "
        "depósito, porque su frente no podría dar veredicto."
    )
    valores = {}
    for campo in campos:
        valores[campo["clave"]] = st.text_input(
            campo["etiqueta"], "", help=campo["ayuda"],
            key=f"{prefijo}_{campo['clave']}_{fila['nombre']}",
        )
    return valores


def _fila_ausente(fila, directorio) -> None:
    """Subir, con la ficha de obtención desplegable justo debajo."""
    nombre = fila["nombre"]
    subido = st.file_uploader(
        f"Subir {nombre}", type=fila["extensiones"], key=f"g_new_{nombre}"
    )
    # SIN VALOR POR DEFECTO, y no es un descuido: esta fecha es la del dia que se
    # DESCARGO el fichero, que no es hoy. Poner hoy seria inventarse el dato — la misma
    # regla por la que `date_text(None)` devuelve vacio y no la fecha de hoy.
    fecha = date_text(
        st.date_input(
            "Fecha de descarga", value=None, key=f"g_nf_{nombre}",
            format="YYYY-MM-DD",
            help="El día que se descargó el fichero, no el de hoy.",
        )
    )
    origen = st.text_input("De dónde salió", "", key=f"g_no_{nombre}")
    procedencia = _casillas_de_procedencia(fila, prefijo="g_np")
    if subido is not None and st.button(f"Validar y registrar {nombre}", key=f"g_nb_{nombre}"):
        try:
            hecho = accept_reference_upload(
                fila["especie"], directory=directorio, filename=nombre,
                payload=subido.getvalue(), date=fecha,
                origin=origen or "subido por la interfaz",
                **procedencia,
            )
        except (ShmirDesignError, ValueError, OSError) as exc:
            # rule2-ok: el fichero NO se ha escrito y el motivo se enseña entero.
            st.error(f"**RECHAZADO** — {exc}")
        else:
            st.success(hecho["texto"])
            st.rerun()
    with st.expander(f"Cómo se consigue {nombre}", expanded=False):
        st.caption(fila["ficha"]["texto"])


def _deposito_opcional(especie: str) -> None:
    """El deposito, alcanzable antes de diseñar — pero como acceso SECUNDARIO.

    El paso 5 solo aparece despues de haber diseñado, y esa es la decision. Pero dejar
    el gestor SOLO ahi dentro quitaba la unica via de subir un fichero a quien acaba de
    abrir la app, y este proyecto tiene decidido que **todo se sube por la interfaz**
    porque quien la usa no conoce el arbol del repositorio.

    Va COLAPSADO y con el titulo diciendo que no hace falta para diseñar: asi se puede
    depositar antes, sin que la pantalla vuelva a leerse como una lista de requisitos.
    """
    with st.expander(
        "Depositar ficheros de referencia (no hace falta ninguno para diseñar)",
        expanded=False,
    ):
        _panel_refinamiento(especie)


def _panel_refinamiento(especie: str) -> None:
    """PASO 5. Los ficheros que deciden que candidatos CAEN, DESPUES de los resultados.

    Antes esto era el paso 3 y se pedia entero antes de diseñar, como si los siete
    frentes sirvieran para lo mismo. No sirven: para obtener candidatos no hace falta
    ninguno. Ver `presentation.WHY_TWO_MOMENTS`.

    La pagina no decide nada aqui (regla 6): el estado de cada fila, su color, el orden
    y si va colapsada salen de `presentation.refinement_panel`, con tests. Si el color
    lo eligiera la pagina segun un umbral, eso seria logica sin test — y un panel que
    pinta en ambar algo que no hace falta manda a buscar un fichero que ya sobra.
    """
    if not especie:
        st.caption(
            "Elige una especie: los ficheros que hacen falta —y cómo se llaman— "
            "dependen de ella."
        )
        return

    directorio = reference_dir()
    panel = refinement_panel(especie, directory=directorio)

    # La frase de encuadre, EN LA SECCION y no en un tooltip: lo que hace falta para
    # leer bien la lista no puede estar detras de un gesto.
    st.info(panel["frase"])
    st.progress(panel["progreso"]["fraccion"], text=panel["progreso"]["texto"])
    st.caption(
        " · ".join(
            f"{e['marca']} **{e['estado']}** {e['significa']}" for e in panel["leyenda"]
        )
    )
    st.caption(WHY_NO_GLOBAL_TOGGLE)
    if is_declared():
        st.caption(f"Se guardan en `{directorio}`. {WHY_A_WORKING_DIR}")

    # EL DEPÓSITO CONTRA LO VERSIONADO. Es el tercer eje y el único que mira los dos
    # sitios a la vez: la siembra respeta lo que ya está y el rol valida contra el
    # manifiesto del propio volumen, así que un fichero viejo aquí es invisible por
    # construcción (errata nº 129). INFORME, no veredicto: que difieran no es un fallo.
    comparacion = deposit_vs_versioned()
    if comparacion["estado"] != DEPOSITO_MISMO_DIRECTORIO:
        distintos = [
            f for f in comparacion["filas"] if f["estado"] == DEPOSITO_DISTINTO
        ]
        with st.expander(
            f"Depósito contra lo versionado — {len(distintos)} distinto(s) de "
            f"{len(comparacion['filas'])}",
            expanded=bool(distintos),
        ):
            st.caption(comparacion["motivo"])
            _tabla(comparacion["filas"], hide_index=True, width="stretch", nombre="casete_deposito_vs_versionado.tsv", clave="tb_casete_deposito_vs_versionado")

    _descargar_todo(directorio)

    filas = panel["filas"]
    if filas and filas[0]["aviso_manifiesto"]:
        st.error(f"**Manifiesto ilegible** — {filas[0]['aviso_manifiesto']}")

    for fila in filas:
        titular = (
            f"{fila['marca']} **{fila['nombre']}** · {fila['frentes_texto']} — "
            f"{fila['por_que']}"
        )
        if fila["colapsada"]:
            # UNA LINEA, pero CON SUS BOTONES: colapsar es no ocupar sitio, no dejar de
            # poder ver, reemplazar, borrar o descargar lo que ya esta.
            with st.expander(titular, expanded=False):
                st.caption(fila["resumen"])
                if fila["presente"]:
                    _fila_presente(fila, directorio)
                else:
                    st.caption(fila["si_no_llega"])
            continue
        with st.container(border=True):
            st.markdown(titular)
            st.caption(fila["si_no_llega"])
            # LA RAMA ABIERTA ELIGE IGUAL QUE LA COLAPSADA. Llamaba a `_fila_ausente`
            # SIEMPRE, asi que un fichero que ESTA y no esta colapsado salia con el
            # hueco de subida en vez de con sus cuatro acciones. Mientras «presente»
            # implicaba «CERRADO» —y CERRADO implicaba colapsada— no se notaba: los
            # botones existian solo dentro del expander, que es lo que hacia que el
            # gestor se leyera como una lista de nombres. Con `SIN PROCEDENCIA` la
            # combinacion presente + abierta existe, y es justo donde hay que poder
            # declarar, ver y reemplazar.
            if fila["presente"]:
                st.caption(fila["resumen"])
                _fila_presente(fila, directorio)
            else:
                _fila_ausente(fila, directorio)


def _estilo() -> None:
    """Inyecta la hoja de estilo. La hoja la MONTA `presentation.page_stylesheet`.

    Estuvo aqui mientras fue tipografia y aire —medidas, no criterios—. Desde el
    2026-09-10 lleva dos reglas que SI son mecanismo: la que impide que el texto se
    atenue al repintar y la que convierte el indicador de ejecucion de Streamlit en un
    aviso legible. Las dos cuelgan de atributos de terceros MEDIDOS en un navegador de
    verdad, asi que necesitan test — y aqui no lo tendrian (regla 6).
    """
    st.markdown(
        f"<style>{page_stylesheet()}</style>", unsafe_allow_html=True,
    )


#: La opcion de NO retomar nada. Va la primera y es la de por defecto: quien entra por
#: primera vez no tiene proyectos, y quien los tiene no siempre quiere el de ayer.
PROJECT_RESUME_NONE = "— empezar de cero —"


def _paso_cero_proyecto():
    """¿Retomas un proyecto guardado? Lo PRIMERO, antes de la especie.

    **Pedido (2026-09-03)**: «si yo esto ya lo he hecho antes y lo tengo grabado en un
    proyecto, por qué no me pregunta antes de nada, al principio».

    Tenia razon y el orden estaba al reves: el proyecto vivia en la barra lateral y
    **despues** de diseñar, asi que para volver a ver lo de ayer habia que repetir hoy
    los tres pasos de la entrada. Ahora la primera pregunta es la que decide si hay que
    hacerlos.

    **Si no hay ningun proyecto guardado, esto NO PINTA NADA.** Una pregunta sin ninguna
    respuesta posible es ruido delante de quien entra por primera vez, que es
    exactamente a quien esta pantalla tiene que guiar.

    La pagina no decide nada: `presentation.project_resume` dice si un proyecto se puede
    reabrir solo y, si no, por que.
    """
    raiz = projects_root()
    try:
        catalogo = project_options(raiz)
    except (ShmirDesignError, ValueError, TypeError, KeyError, OSError) as exc:
        # rule2-ok: frontera de la interfaz, y LA UNICA PANTALLA QUE NO SE PUEDE SALTAR.
        # El motivo entero, sin degradar, y la pagina sigue por el camino normal — que
        # es el que puede pedir la secuencia. Un aborto aqui la mataba antes de pintar
        # nada, incluida la explicacion (errata nº 150). La lista de tipos es amplia a
        # proposito: lo que llega de un fichero del volumen puede fallar de mas formas
        # que las nuestras, y ninguna justifica dejar la app sin arrancar.
        st.error(
            f"**PARA** — no se ha podido leer la lista de proyectos: {exc}. La entrada "
            f"se pide por los pasos 1 y 2, como el primer día."
        )
        return None
    ilegibles = catalogo["ilegibles"]
    # SIN NINGUNO, LA PANTALLA DICE DONDE HA MIRADO (errata nº 152). Aqui habia un
    # `return None` mudo, y un cero se lee como «no tengo ninguno guardado» cuando lo que
    # ha pasado puede ser «he mirado en otro sitio» — que es el caso cuando
    # `SHMIR_PROJECT_DIR` no llega al proceso y los proyectos acaban dentro de la imagen.
    # No se pinta la caja entera: una pregunta sin ninguna respuesta posible sigue siendo
    # ruido para quien entra el primer dia. Lo que se pinta es la RUTA.
    if not catalogo["slugs"] and not ilegibles:
        sitio = projects_location()
        (st.warning if sitio["avisa"] else st.caption)(sitio["texto"])
        return None

    with st.container(border=True):
        st.markdown("**¿Retomas un proyecto guardado?**")
        st.caption(PROJECT_RESUME_HELP)
        # LO QUE NO SE HA PODIDO LEER, NOMBRADO. Esconderlo seria peor que el aborto:
        # quien busca su proyecto no lo encuentra y no sabe por que.
        for roto in ilegibles:
            st.error(f"**{roto['slug']}** no se ha podido leer — {roto['motivo']}")
        if not catalogo["slugs"]:
            st.caption(
                "No queda ningún proyecto legible, así que la entrada se pide por los "
                "pasos 1 y 2 como el primer día. Lo de arriba dice por qué."
            )
            return None
        columnas = st.columns([4, 1])
        with columnas[0]:
            elegido = st.selectbox(
                "Proyecto guardado",
                [PROJECT_RESUME_NONE] + catalogo["slugs"],
                key="p0_slug", label_visibility="collapsed",
                format_func=lambda x: (
                    x if x == PROJECT_RESUME_NONE
                    else catalogo["etiquetas"].get(x, x)
                ),
            )
        with columnas[1]:
            abrir = st.button("Abrir", width="stretch", key="p0_abrir")

        # UN BOTON DE STREAMLIT VALE `True` UN SOLO RERUN, y en Streamlit cada tecla es
        # un rerun: sin recordar el slug, el proyecto retomado desapareceria al tocar
        # cualquier control de la pagina. Es la errata nº 42, y aqui se hereda su
        # solucion — se recuerda el SLUG, no el almacen, para que el md5 se compruebe en
        # cada repintado.
        if abrir and elegido != PROJECT_RESUME_NONE:
            st.session_state["p0_retomado"] = elegido
        if elegido == PROJECT_RESUME_NONE:
            st.session_state.pop("p0_retomado", None)

        # EL NOMBRE SE CAMBIA AQUI, que es donde se LEEN los nombres. Renombrar existia
        # solo en «Gestionar proyectos», en la barra lateral — y esa barra no aparece
        # hasta haber diseñado, asi que para cambiarle el nombre a un proyecto habia que
        # volver a subir la secuencia y correr el diseño entero.
        #
        # Se renombra el ELEGIDO y no el abierto: el nombre se cambia justo cuando no se
        # reconoce cual es, o sea ANTES de abrirlo.
        slug = st.session_state.get("p0_retomado", "")
        objetivo = slug or ("" if elegido == PROJECT_RESUME_NONE else elegido)
        if objetivo:
            _renombrar(raiz, objetivo, catalogo)
        if not slug:
            return None
        try:
            vuelta = project_resume(raiz, slug)
        except (ShmirDesignError, ValueError, OSError) as exc:
            # rule2-ok: frontera de la interfaz. El motivo entero, sin degradar.
            st.error(f"**PARA** — {exc}")
            st.session_state.pop("p0_retomado", None)
            return None

        if not vuelta["reabrible"]:
            # NO se cae a un camino que finja: se dice que falta y se sigue por el
            # normal, que es el que puede pedirlo.
            #
            # Y EL PROYECTO SE QUEDA ELEGIDO. Aqui se hacia `pop`, y eso tenia dos
            # consecuencias que se reportaron juntas: el aviso se pintaba UNA vez y
            # desaparecia al primer repintado —o sea a la primera tecla— mientras la
            # exigencia de contestar los pasos 1 y 2 seguia ahi, asi que la app dejaba
            # de explicar por que preguntaba; y al subir la secuencia habia que ir a la
            # barra lateral a elegir a mano el proyecto que YA se habia elegido aqui.
            # Devolverlo como PENDIENTE cierra las dos: el aviso dura lo que dura el
            # motivo, y la barra lateral lo abre en cuanto haya entrada — que es cuando
            # la migracion se escribe sola (errata nº 80).
            st.warning(f"**{vuelta['nombre']}** — {vuelta['motivo']}")
            if st.button("Elegir otro proyecto", key="p0_soltar_pendiente"):
                st.session_state.pop("p0_retomado", None)
                st.rerun()
            return {**vuelta, "pendiente": slug}

        st.success(
            f"Retomado **{vuelta['nombre']}** — {vuelta['especie']}, "
            f"{len(vuelta['secuencia'])} nt. Los pasos 1 y 2 ya están contestados."
        )
        # EL PANEL LATERAL NO VUELVE A PREGUNTAR: recibe lo retomado por parámetro y
        # enseña este proyecto abierto. Sembrar el estado de su casilla era el mecanismo
        # equivocado —`setdefault` no escribe nada en cuanto el widget se ha pintado una
        # vez, que es siempre— y además dejaba la pregunta hecha dos veces.
        if st.button("Dejarlo y empezar de cero", key="p0_soltar"):
            st.session_state.pop("p0_retomado", None)
            st.rerun()
        return {**vuelta, "pendiente": ""}


def _renombrar(raiz, slug: str, catalogo) -> None:
    """Cambiar el nombre visible de un proyecto, donde se elige el proyecto.

    **Pedido (2026-09-04)**: «¿me podrías añadir algo para editar el nombre del
    proyecto?». Lo que faltaba no era la capacidad —`store.rename` existe y apunta el
    cambio en el log— sino el SITIO: estaba detrás de haber diseñado.

    La pagina no escribe nada: `presentation.project_rename` es quien toca el proyecto y
    quien deja el suceso fechado en su historial (regla 6).
    """
    nombres = {str(f["slug"]): str(f["nombre"]) for f in catalogo["filas"]}
    with st.expander(f"Cambiar el nombre de «{nombres.get(slug, slug)}»"):
        st.caption(PROJECT_ENTRY_HELP)
        # LA CONFIRMACION SOBREVIVE AL REPINTADO. La etiqueta del desplegable se monta
        # arriba, asi que hay que repintar para que enseñe el nombre nuevo — y sin esto
        # el cartel que dice que ha cambiado se iria con el repintado. Mismo mecanismo
        # que `_guardar_corrida` (errata nº 54).
        hecho_antes = st.session_state.pop("p0_renombrado", "")
        if hecho_antes:
            st.success(hecho_antes)
        nombre = st.text_input(
            "Nombre visible", value=nombres.get(slug, slug),
            key=f"p0_nom_{slug}", help=PROJECT_RENAME_HELP,
        )
        if not st.button("Guardar el nombre", key=f"p0_ren_{slug}"):
            return
        try:
            hecho = project_rename(
                project_open(raiz, slug), nombre, date=today_text()
            )
        except (ShmirDesignError, ValueError, OSError) as exc:
            # rule2-ok: frontera de la interfaz. No se ha cambiado nada y se dice.
            st.error(f"**PARA** — {exc}")
            return
        if not hecho["cambio"]:
            st.info(hecho["texto"])
            return
        st.session_state["p0_renombrado"] = hecho["texto"]
        st.rerun()


def _cabecera_paso(numero: int, guia) -> None:
    """El encabezado de un paso: numero pequeño, titulo llano grande, lede corto (qué
    hacer) y el «por qué» PLEGADO.

    El por qué es la explicación larga —el motivo del paso—, y apilada bajo cada titulo
    suma párrafos grises que alargan la página. Va a un expander: el detalle queda a un
    clic, no se pierde (AppTest y el lector entran en él), y la página se lee de un
    vistazo. Lo que SÍ se queda visible es el lede, que es la instrucción accionable.
    """
    st.markdown(f'<div class="sd-paso">Paso {numero}</div>', unsafe_allow_html=True)
    st.header(guia["titulo"], anchor=False)
    st.markdown(f'<div class="sd-lede">{guia["que_se_pide"]}</div>',
                unsafe_allow_html=True)
    with st.expander("¿Por qué importa este paso?"):
        st.caption(guia["por_que"])


def main() -> None:
    st.set_page_config(page_title="shmir-design", layout="wide")
    _estilo()
    st.title("shmir-design")

    # QUE VERSION ESTA SIRVIENDO ESTO, arriba del todo y sin abrir nada. Reportado tres
    # veces como «esta fusionado pero no lo veo»: sin el sello en pantalla, «esta
    # desplegado» y «lo estas viendo» son indistinguibles desde aqui, y separarlos exige
    # que alguien vaya a mirar el despliegue. El dato ya lo tenia la app —`SHMIR_BUILD`,
    # que el hub pasa desde `RAILWAY_GIT_COMMIT_SHA`— y su unico consumidor era la
    # cabecera de un FASTA: habia que generar un artefacto para leerlo.
    sello = build_banner()
    st.caption(sello["texto"])
    with st.expander("¿No ves algo que debería estar?", expanded=False):
        st.markdown(sello["ayuda"])
        st.code(sello["commit"], language=None)

    # EL INICIO, que no existia. Sin el, la primera pantalla es un formulario sin
    # pregunta: quien entra no sabe si esta herramienta hace lo que necesita.
    st.markdown(f'<div class="sd-lede">{APP_PURPOSE}</div>', unsafe_allow_html=True)
    st.info(WHAT_YOU_NEED)

    # Los servicios externos bajan a un desplegable. Arriba del todo eran tres botones
    # sin contexto delante de alguien que todavia no sabe que hace la app.
    # LA CAPACIDAD DEL ENTORNO, arriba y visible. No es un fichero que falte —eso se
    # consigue— sino algo que se instala en la imagen, y confundirlos manda al usuario a
    # buscar un fichero que no existe.
    plegado = folding_capability()
    if not plegado["disponible"]:
        st.warning(plegado["texto"])

    with st.expander("Servicios externos con los que contrastar un diseño"):
        enlaces = st.columns(len(EXTERNAL_TOOLS) + 2)
        # zip-ok: se piden DOS columnas de mas que herramientas, a proposito, para que
        # los botones no se estiren a todo el ancho. Las dos ultimas quedan vacias.
        for columna, herramienta in zip(enlaces, EXTERNAL_TOOLS):
            with columna:
                # SIN DIRECCION NO SE OFRECE EL ENLACE. Medido con Chromium por el proxy:
                # `st.link_button(label, "")` pinta un `<a href="">` que resuelve a la
                # PROPIA pagina, asi que abre una pestaña con la app y no hace nada de lo
                # que anuncia. La regla 4 prohibe inventarle la URL, asi que lo honesto es
                # el boton desactivado con el motivo en el tooltip (`url_note`).
                utilizable = link_usable(herramienta.url)
                st.link_button(
                    f"↗ {herramienta.name}", herramienta.url,
                    help=herramienta.tooltip if utilizable else herramienta.url_note,
                    width="stretch", disabled=not utilizable,
                )
        st.caption(
            "Sus direcciones no se han podido comprobar desde este entorno y **ningun "
            "código las llama**: se abren a mano. El score que devuelva miRarchitect "
            "entra por `tools/import_scores.py`, nunca calculado aquí."
        )
    st.divider()

    # Todos los ajustes avanzados salen de UN solo expander del sidebar (defaults
    # verificados, normalmente no se tocan). Antes la accesibilidad y los recursos se
    # leían sueltos más abajo, a peso completo en el sidebar; ahora van juntos y plegados.
    (umbrales, config, min_bloque, accesibilidad,
     seeds_file, usar_arranque, repeats_file, scaffold_file) = panel_umbrales()

    # ── PASO 0 · ¿RETOMAS ALGO? ─────────────────────────────────────────────────
    #
    # Lo PRIMERO. Antes vivia en la barra lateral y DESPUES de diseñar, asi que para
    # volver a ver lo de ayer habia que repetir hoy los tres pasos de la entrada.
    # DOS COSAS DISTINTAS SALEN DEL PASO 0, y confundirlas es lo que hacía que un
    # proyecto elegido y sin entrada se comportara como si no se hubiera elegido:
    #   · `retomado`  — se puede reabrir SOLO: contesta los pasos 1 y 2;
    #   · `pendiente` — se eligió, y le falta la entrada. NO contesta nada, pero es el
    #                   proyecto que hay que abrir en cuanto la haya, sin volver a
    #                   preguntar por él en la barra lateral.
    resumen = _paso_cero_proyecto()
    pendiente = str((resumen or {}).get("pendiente", ""))
    retomado = resumen if resumen and resumen["reabrible"] else None

    # LA ACCION SE RESUELVE AQUI ARRIBA, en UN solo sitio, porque ahora la usan DOS
    # cosas: lo de siempre (pintar resultados / el paso 5) y, nuevo, PLEGAR la entrada
    # una vez diseñado — el Paso 2 se mete en un expander que se colapsa solo. Ir a
    # resultados es dejar de ver la rejilla de subida sin perderla: el expander sigue
    # renderizando sus uploaders (conservan el fichero), sólo se pliega. `design_action`
    # sólo mira `session_state` y si se ha retomado, los dos conocidos ya aquí.
    accion = design_action(st.session_state.get("accion"), resumed=retomado is not None)

    # ── PASO 1 · ESPECIE ────────────────────────────────────────────────────────
    #
    # Desplegable, no caja de texto. Y SIN valor por defecto: uno preseleccionado
    # —«modelo»— parece configurado y deja la colision de seed y la especificidad rotas
    # sin decir por que. Las opciones salen de `species.SPECIES`; la pagina no tiene
    # ninguna lista propia.
    if retomado is not None:
        # PASO 1 CONTESTADO POR EL PROYECTO. Volver a preguntar la especie dejaria abierto
        # contestar otra distinta de la que el proyecto guarda, y entonces los catalogos
        # con los que se contrasta serian los del animal equivocado.
        nombre_modelo = retomado["especie"]
        st.caption(f"Paso 1 · especie — **{nombre_modelo}**, del proyecto.")
    else:
        # La cabecera del paso NO se repinta una vez diseñado: una pregunta grande sobre
        # algo ya contestado estorba al panel. El desplegable sí se queda —conserva la
        # especie elegida y deja cambiarla— sólo pierde el titular.
        if accion != ACCION_DISENAR:
            _cabecera_paso(1, step_plain(1))
        opciones = species_options()
        # El desplegable, ESTRECHO, y la nota a su derecha. A todo lo ancho, la frase que
        # explica que pasa con esa especie caia debajo y a 14 px.
        izquierda, derecha = st.columns([2, 3])
        with izquierda:
            elegida = st.selectbox(
                "Especie",
                [o["valor"] for o in opciones],
                index=species_default(),
                placeholder="elige una",
                format_func=lambda v: next(
                    o["etiqueta"] for o in opciones if o["valor"] == v
                ),
                label_visibility="collapsed",
            )
        nombre_modelo = elegida or ""
        if elegida is not None and species_needs_name(elegida):
            # Que frentes quedan cerrados se dice AL ELEGIR la opcion, no despues de
            # teclear un nombre: la pregunta que se esta contestando es «¿me sirve esta app
            # para mi especie?», y contestarla tarde es no contestarla.
            generico = species_choice_note(elegida)
            st.warning(generico["texto"])
            for cerrado in generico["cerrados"]:
                st.caption(f"· {cerrado}")
            st.caption(f"**Como declararla:** {generico['como_declararla']}")
            nombre_modelo = st.text_input(
                "Nombre científico de la especie",
                "",
                help="Se usa para nombrar sus ficheros. No la declara: eso se hace en species.py.",
            )
        if nombre_modelo and not species_needs_name(elegida or ""):
            nota = species_choice_note(nombre_modelo)
            llano = species_plain(nombre_modelo)
            with derecha:
                # LO LLANO DELANTE, el detalle tecnico un clic mas adentro. No se sustituye:
                # los tres identificadores deciden contra que catalogos se comprueba, y
                # borrarlos seria perder la procedencia.
                (st.warning if llano["bloquea"] else st.success)(llano["texto"])
                with st.expander("Qué identificadores se van a usar"):
                    st.caption(llano["detalle"])
            if nota["bloquea"]:
                for cerrado in nota["cerrados"]:
                    st.caption(f"· {cerrado}")
                st.caption(f"**Como declararla:** {nota['como_declararla']}")


    # (Accesibilidad y recursos externos ya se leyeron arriba, dentro del expander
    # «Ajustes avanzados» de `panel_umbrales`. El campo «gen diana» no existe a
    # propósito: las variantes se declaran por especie en `data/diana/variantes.toml`.)

    if not nombre_modelo:
        st.info(
            "Elige una especie para continuar. Sin saberla no se puede comprobar nada: "
            "los catálogos con los que se contrasta un diseño son distintos en cada "
            "animal."
        )
        return

    # ── PASO 2 · SECUENCIA ──────────────────────────────────────────────────────
    if retomado is not None:
        # PASO 2 CONTESTADO POR EL PROYECTO. La secuencia sale de lo guardado, no de un
        # fichero: eso es lo que hace que retomar no sea repetir. Y NO se ofrece subir
        # otra encima — seria cambiarle la entrada a un registro de decisiones ya
        # tomadas, que es justo lo que `project_open` comprueba por md5 para impedir.
        secuencia_modelo = retomado["secuencia"]
        modelo = diana = gb_modelo = gb_diana = None
        nombre_diana = None
        st.caption(
            f"Paso 2 · secuencia — **{len(secuencia_modelo)} nt** del proyecto "
            f"**{retomado['nombre']}**, con su anatomía."
        )
    else:
        # Igual que el paso 1: la cabecera no se repinta una vez diseñado. La rejilla de
        # subida ya baja a un expander plegado (abajo), así que el titular sobra.
        if accion != ACCION_DISENAR:
            _cabecera_paso(2, step_plain(2))
        # LA REJILLA ES 2x2 Y NO DOS COLUMNAS DE TRES. Antes, la izquierda llevaba el
        # mRNA del diseño y su GenBank y la derecha la SEGUNDA especie entera, así que
        # los dos controles de una misma especie quedaban en columnas distintas y los de
        # especies distintas, pegados. Ahora la columna es la ESPECIE y la fila es el
        # TIPO de fichero: arriba lo del diseño, abajo lo de la segunda; a la izquierda
        # la secuencia, a la derecha su anotación.
        #
        # Y LAS CUATRO TARJETAS LLEVAN EL MISMO CONTENIDO —título, subida y biblioteca—
        # para que el alto lo iguale el navegador solo. El desplegable de la segunda
        # especie va FUERA, encima de su fila: dentro de una tarjeta la hacía más alta
        # que su pareja, y clavar una altura a ojo sólo aguanta hasta el primer cambio
        # de tipografía.
        # LA ENTRADA SE PLIEGA AL DISEÑAR. Mismo expander SIEMPRE (no se alterna el
        # tipo de contenedor: eso le cambiaria la identidad a los uploaders y Streamlit
        # perderia el fichero subido). Solo cambia `expanded`: abierto mientras no se ha
        # diseñado, plegado despues — la rejilla sigue renderizada dentro, asi que el
        # mRNA no se pierde; ir a resultados es dejar de VERLA, no soltarla.
        with st.expander(
            "📄 Secuencia del gen"
            + (" — subida; despliega para cambiarla" if accion == ACCION_DISENAR else ""),
            expanded=(accion != ACCION_DISENAR),
        ):
            arriba = st.columns(2)
            with arriba[0], st.container(border=True):
                st.markdown("**Especie del diseño** · secuencia")
                modelo = _panel_biblioteca(
                    "mrna_diseno",
                    st.file_uploader(
                        "mRNA — especie del diseño", type=["fa", "fasta", "txt"],
                    ),
                )
            with arriba[1], st.container(border=True):
                st.markdown("**Especie del diseño** · anotación")
                gb_modelo = _panel_biblioteca(
                    "genbank_diseno",
                    st.file_uploader(
                        "GenBank de la especie del diseño (.gb, PREFERENTE)",
                        type=["gb", "gbk", "genbank"],
                        help="El CDS anotado del RefSeq. Es la via más fiable de resolver la "
                             "anatomía: sin el, las coordenadas del CDS las tecleas tu y los "
                             "tercios salen NO_FIABLE.",
                    ),
                )
            opciones_diana = [o for o in opciones if o["valor"] != nombre_modelo]
            segunda = st.columns([2, 3])
            with segunda[0]:
                nombre_diana = st.selectbox(
                    "Segunda especie (opcional, para bloques conservados)",
                    [o["valor"] for o in opciones_diana],
                    index=None,
                    placeholder="ninguna",
                    format_func=lambda v: next(
                        o["etiqueta"] for o in opciones_diana if o["valor"] == v
                    ),
                )
            abajo = st.columns(2)
            with abajo[0], st.container(border=True):
                st.markdown("**Segunda especie** · secuencia *(opcional)*")
                diana = _panel_biblioteca(
                    "mrna_segunda",
                    st.file_uploader(
                        "mRNA — segunda especie (opcional)", type=["fa", "fasta", "txt"],
                    ),
                )
            with abajo[1], st.container(border=True):
                st.markdown("**Segunda especie** · anotación *(opcional)*")
                gb_diana = _panel_biblioteca(
                    "genbank_segunda",
                    st.file_uploader(
                        "GenBank de la segunda especie (.gb, opcional)",
                        type=["gb", "gbk", "genbank"],
                        help="Lo mismo para la segunda especie.",
                    ),
                )
        # UNA sola variable para «la secuencia con la que se va a trabajar», venga de un
        # fichero subido o de un proyecto retomado. Con dos caminos y dos nombres, todo
        # lo de abajo tendría que acordarse de cuál mirar — y ése es el patrón que este
        # proyecto lleva persiguiendo desde `resolve.py`.
        secuencia_modelo = _fasta_sequence(modelo) if modelo else None

    # ── PASO 3 · FICHEROS DE REFERENCIA, LOS DE DISEÑAR ─────────────────────────
    #
    # SOLO lo imprescindible para OBTENER candidatos, que hoy es nada. Los que deciden
    # cuales CAEN van en el paso 5, DESPUES del boton: pedirlos todos aqui hacia creer
    # que sin ellos no se puede empezar, y eso es falso — se puede diseñar hoy y refinar
    # mañana. Ver `presentation.WHY_TWO_MOMENTS`.
    # LA ACCION SE RESUELVE UNA VEZ, aqui, y la usan los DOS sitios que dependian de
    # ella. Habia dos definiciones: esta preguntaba solo por el boton y la de mas abajo
    # sabia ademas que retomar un proyecto es ver su resultado. Con un proyecto retomado
    # se pintaban los modales y NO se pintaba el paso 5 (errata nº 124). `accion` ya se
    # resolvio arriba —se necesita antes, para plegar la entrada—; aqui solo se usa.
    pasos = steps_rows(
        species=nombre_modelo,
        sequence_loaded=secuencia_modelo is not None,
        directory=reference_dir(),
        designed=accion == ACCION_DISENAR,
    )
    # EL PASO DE «FICHEROS DE REFERENCIA PARA DISEÑAR» YA NO ESTA AQUI, y no es una
    # supresion: es que su lista esta VACIA —para obtener candidatos no hace falta
    # ningun fichero— y un paso vacio delante del boton hace creer que falta algo. Lo
    # que si hace falta para refinar se pide DESPUES, en su sitio. Es la doctrina de los
    # dos momentos (`WHY_TWO_MOMENTS`) aplicada tambien a la pantalla, no solo al texto.

    if not secuencia_modelo:
        st.info(
            "Sube la secuencia del mensajero que quieres apagar y podrás continuar. Si "
            "subes también la de otra especie, se buscan además los tramos idénticos "
            "entre las dos — que son los sitios donde un mismo shmiR valdría para las "
            "dos."
        )
        _deposito_opcional(nombre_modelo)
        return
    if diana and not nombre_diana:
        st.error(
            "**PARA** — has subido una segunda secuencia sin decir de que especie es. "
            "Sin especie no se puede comprobar que sus ficheros sean los suyos."
        )
        return

    try:
        seeds = BOOTSTRAP_SEEDS if usar_arranque else None
        if seeds_file is not None:
            seeds = parse_seed_table(_read_upload(seeds_file), source=seeds_file.name)
        mask = None
        if repeats_file is not None:
            intervalos = tuple(
                (int(a), int(b))
                for a, b in (
                    linea.split()
                    for linea in _read_upload(repeats_file).splitlines()
                    if linea.strip() and not linea.startswith("#")
                )
            )
            mask = RepeatMask(intervals=intervalos, source=repeats_file.name)
        scaffold = SGEP_SCAFFOLD
        if scaffold_file is not None:
            ruta = upload_path(tempfile.mkdtemp(), scaffold_file.name)
            ruta.write_bytes(scaffold_file.getvalue())
            scaffold = load_scaffold(ruta)

        # El cableado fichero->filtro vive en `manifest.ROLES` y la carga en
        # `resources.py`, las dos con tests. Ya no hay casilla que lo active: si un
        # fichero esta y es valido, se usa. Ignorar uno se hace POR FICHERO y con el
        # motivo escrito (`deposito.Ignored`), que viaja al veredicto.
        # `species=` no es cosmetico: sin el, el manifiesto conecta cada fichero por su
        # ROL sin mirar que especie se esta diseñando, y `rmsk_mouse.out` cabe de sobra
        # en un transcrito humano sin salirse de rango. Es el mismo agujero que cierra
        # `RepeatMask.query_length` un nivel mas abajo.
        #
        # Y SE REUTILIZA MIENTRAS EL DEPOSITO NO CAMBIE (errata nº 161). Conectar lee y
        # parsea TODOS los ficheros, y esto corre en CADA repintado: con
        # `transcriptoma_3utr_human.fa` dentro son ~5 s y ~750 MB por tecla, y durante el
        # repintado conviven la copia vieja y la nueva. La decision de si lo cacheado
        # sirve NO vive aqui —la toma `cached_run`, el mismo guardia que usan los
        # modales—; la pagina solo guarda y pregunta.
        huella_deposito = deposit_fingerprint(
            reference_dir(), species=nombre_modelo,
        )
        conectado = cached_run(
            st.session_state.get("recursos_conectados"), huella_deposito,
        )
        recursos = conectado["resultado"]
        if recursos is None:
            with st.spinner("Conectando los ficheros del depósito…"):
                recursos = load_from_manifest(
                    reference_dir(), species=resolve_species(nombre_modelo),
                )
            st.session_state["recursos_conectados"] = (huella_deposito, recursos)

        secuencias = {nombre_modelo: secuencia_modelo}
        genbanks = {nombre_modelo: gb_modelo}
        if diana:
            secuencias[nombre_diana] = _fasta_sequence(diana)
            genbanks[nombre_diana] = gb_diana
    except (ShmirDesignError, ValueError, OSError) as exc:
        # rule2-ok: frontera de la interfaz. El fallo se enseña entero al usuario y no
        # se pinta ningun resultado: no hay degradado silencioso.
        st.error(f"**PARA** — {exc}")
        return

    if recursos is not None:
        panel_conectados = connected_panel(recursos)
        # EL AVISO VA FUERA DEL DESPLEGABLE, y arriba. Es una tarea pendiente —«falta el
        # gen diana, y sin el todo sitio parece un off-target»— no una nota al pie de la
        # lista de lo que sí funcionó; dentro del desplegable colapsado no lo lee nadie.
        for aviso in panel_conectados["avisos"]:
            st.warning(aviso)
        with st.expander(
            panel_conectados["titulo"], expanded=panel_conectados["expandido"],
        ):
            st.code(panel_conectados["texto"], language=None)

    if not scaffold.verified:
        st.warning(
            "**ANDAMIO_NO_VERIFICADO** — las secuencias flanqueantes de este andamio no "
            "han sido contrastadas contra la publicación original. El aviso viaja "
            "también en cada fila del TSV de oligos y no se puede silenciar."
        )

    # ── PASO 4 · DISEÑAR ────────────────────────────────────────────────────────
    #
    # Dos botones, y ninguno de los dos calcula nada por su cuenta: fijan que se pidio.
    # Sin esto la pagina lanzaba el diseño entero en cuanto se subia un FASTA, asi que
    # una corrida de minutos —manifiesto conectado y accesibilidad— empezaba sin avisar
    # y la estimacion no habria servido de nada: llegaba cuando ya estaba corriendo.
    # EL PASO 3 NO SE PINTA SI SE HA RETOMADO: sus candidatos ya están abajo, y un
    # «Nada más, dale al botón» encima de una tabla que ya está hecha es un botón que no
    # tiene nada que hacer. Es la misma regla de la casilla inerte de BLAST — un control
    # que no se distingue de uno que funciona.
    if retomado is None:
        _cabecera_paso(3, step_plain(3))
        acciones = st.columns([2, 2, 3])
        with acciones[0]:
            if st.button(BUTTON_DESIGN, type="primary", width="stretch"):
                st.session_state["accion"] = ACCION_DISENAR
                # UN CLIC BASTA, y sin esto hacian falta DOS (errata nº 161). `accion`
                # se resuelve ARRIBA, antes de pintar el boton, asi que en el repintado
                # que lo pulsa ya vale None: la pagina vuelve a decir «Todo listo» y no
                # corre nada. Es la misma pieza que la errata nº 54 — escribir en
                # `session_state` no repinta lo que ya se pinto — puesta en el otro
                # boton de la aplicacion.
                st.rerun()
        with acciones[1]:
            if st.button(
                BUTTON_ESTIMATE,
                width="stretch",
                help=(
                    "Cronometra una pasada de los criterios más lentos y multiplica. No "
                    "busca nada: sólo dice si esto son segundos o minutos."
                ),
            ):
                st.session_state["accion"] = ACCION_ESTIMAR
                # Lo mismo, y no se arregla solo el de al lado: un arreglo repetido a
                # mano es una costumbre, no un mecanismo (principio nº 31). Lo que lo
                # convierte en mecanismo es el guardia de
                # `test_UN_CLIC_basta_para_DISENAR.py`.
                st.rerun()

    # RETOMAR ES VER EL RESULTADO. Pedir otra vez «Buscar candidatos» sobre un proyecto
    # que ya los tiene guardados es pedir que se repita lo que se acaba de recuperar.
    # Ya resuelta arriba, en UN solo sitio: ver `presentation.design_action`.
    if accion is None:
        st.info(
            "Todo listo. **Estimar coste** dice cuanto va a tardar sin diseñar nada; "
            "**Diseñar** lanza la corrida."
        )
        _deposito_opcional(nombre_modelo)
        return

    try:
        # La anatomia se resuelve UNA vez por especie: si el mRNA no coincide con una
        # referencia verificada, aqui es donde se piden las coordenadas del 3'UTR.
        if retomado is not None:
            # LA ANATOMIA VIENE DEL PROYECTO y no se vuelve a resolver: resolverla otra
            # vez podria dar una frontera distinta de aquella sobre la que se emitieron
            # los veredictos que el log guarda, y con ella cambiarian los tercios, la
            # region de cada ventana y las zonas de polyA. El transcrito de referencia se
            # busca por md5, igual que lo hace `anatomia()`.
            md5_entrada = sequence_md5(secuencia_modelo)
            transcrito_retomado = next(
                (r for r in REFERENCES.values() if r.md5 == md5_entrada), None
            )
            anatomias = {
                nombre_modelo: (transcrito_retomado, retomado["anatomia"]),
            }
        else:
            anatomias = {
                nombre: anatomia(secuencia, nombre, genbanks[nombre])
                for nombre, secuencia in secuencias.items()
            }
        # El codon de parada es aviso duro, igual que en el CLI: un CDS corrido corre
        # tambien el 3'UTR y con el todos los tercios.
        avisos_anatomia = {
            nombre: check_boundaries(secuencias[nombre], anat)
            for nombre, (_, anat) in anatomias.items()
        }
        for nombre, avisos in avisos_anatomia.items():
            for aviso in avisos:
                st.warning(f"**{nombre}** — {aviso}")

        if accion == ACCION_ESTIMAR:
            for nombre, (_, anat) in anatomias.items():
                st.subheader(f"{nombre} — estimación")
                st.code(
                    # La MISMA secuencia y la MISMA anatomia que la corrida. Pasarle el
                    # 3'UTR mientras `bloque_especie` tila el transcrito entero hacia que
                    # la estimacion contara 1221 ventanas y el resultado 2170, las dos
                    # cifras en la misma pantalla. Ver `WHY_THE_ESTIMATE_NEEDS_ANATOMY`.
                    cost_text(
                        secuencias[nombre],
                        anatomy=anat,
                        resources=recursos,
                        accessibility=accesibilidad,
                        thresholds=umbrales,
                    ),
                    language=None,
                )
            return
        # La decision de si hay algo que comparar vive en presentation.py, con test:
        # la pagina no decide nada.
        conservacion = conservation_for(
            {
                nombre: _utr3(secuencias[nombre], anat)
                for nombre, (_, anat) in anatomias.items()
            },
            min_length=min_bloque,
            thresholds=umbrales,
        )
        if conservacion is None:
            st.info(
                "Con una sola especie no hay nada que comparar. Si subes la secuencia de "
                "otra, se buscan los tramos idénticos entre las dos: son los únicos "
                "sitios donde un mismo shmiR podría servir para las dos."
            )

        # El proyecto: uno por especie analizada. Se abre AQUI, con la anatomia ya
        # resuelta, porque el proyecto la guarda — y sin ella el propio proyecto sale
        # marcado NO_FIABLE, que es informacion y no un fallo.
        proyectos = {
            nombre: _panel_proyecto(
                nombre, secuencias[nombre], anat,
                retomado=retomado, pendiente=pendiente,
            )
            for nombre, (_, anat) in anatomias.items()
        }

        ficheros: dict[str, str] = {}
        for nombre, (transcrito, anat) in anatomias.items():
            ficheros.update(
                bloque_especie(
                    nombre, transcrito, secuencias[nombre], anat, umbrales, config,
                    seeds, mask, scaffold, conservacion, recursos, accesibilidad,
                    proyectos.get(nombre),
                )
            )
    except (ShmirDesignError, ValueError, OSError) as exc:
        # rule2-ok: frontera de la interfaz, mismo criterio que arriba.
        st.error(f"**PARA** — {exc}")
        return

    st.subheader("Descargas")
    # EL ZIP LO MONTA EL NUCLEO, y con fecha fija. La pagina lo armaba aqui con
    # `zipfile` directamente, asi que (a) se ofrecia aunque `ficheros` estuviera vacio
    # —22 bytes que parecen una copia hecha— y (b) cambiaba de bytes en cada repintado,
    # que es lo que hace que la descarga empiece y no llegue. Ver
    # `gestor.WHY_A_ZIP_MUST_NOT_CHANGE`.
    paquete = downloads_zip(
        ficheros, species=nombre_modelo,
        date=today_text(),
    )
    if paquete["hay"]:
        st.download_button(
            DOWNLOAD_BUTTON_RESULTS, paquete["datos"], paquete["nombre"],
            "application/zip",
        )
        st.caption(paquete["texto"])
        for nombre, contenido in sorted(ficheros.items()):
            st.download_button(nombre, contenido, nombre, "text/plain", key=f"dl_{nombre}")
            # Y SU BLOQUE COPIABLE. Sin el, la alternativa del ZIP era este boton suelto
            # —otra descarga— y la de este boton, ninguna. Ahora la alternativa de los dos
            # es el texto de abajo, que no comparte mecanismo con ninguno.
            _segunda_via(contenido, nombre=nombre, clave=f"res_{nombre}")
    else:
        st.info(paquete["texto"])

    # ── PASO 5 · REFINAMIENTO ───────────────────────────────────────────────────
    #
    # AQUI ABAJO y no arriba: los candidatos de mas arriba son PROVISIONALES, y cada
    # fichero de esta seccion puede tumbar alguno. Puesto antes del boton se leia como
    # una lista de requisitos para empezar.
    quinto = pasos[4]
    if quinto["visible"]:
        st.divider()
        st.subheader(f"5) {quinto['titulo']}")
        st.caption(quinto["detalle"])
        _panel_refinamiento(nombre_modelo)





def _clave_de_subida(base: str) -> str:
    """La clave del `file_uploader`, con un CONTADOR que permite VACIARLO.

    Streamlit retiene el fichero soltado mientras el widget conserve su clave, y en
    Streamlit **cada tecla es un repintado**: si lo que se soltó hace abortar algo, el
    aborto vuelve en cada uno. Reportado el 2026-09-07: *«si al recargar vuelve a estar
    puesto y vuelve a abortar, quedo atrapado sin forma de quitarlo»*.

    Cambiar la clave es lo único que descarta lo subido sin recargar. Va aqui —y no en
    cada modal— porque los TRES que suben fichero tienen el mismo problema, y arreglar
    solo el que se reporto es como se llega a tener tres.
    """
    return f"{base}__{st.session_state.get(f'{base}__vaciados', 0)}"


def _boton_de_quitar(base: str, subido) -> None:
    """«Quitar el fichero», al lado del uploader y SOLO cuando hay uno puesto."""
    if subido is None:
        return
    if st.button("Quitar el fichero", key=f"{base}__quitar", help=QUITAR_SUBIDA_AYUDA):
        st.session_state[f"{base}__vaciados"] = (
            st.session_state.get(f"{base}__vaciados", 0) + 1
        )
        st.rerun()


def _guardar_corrida(proyecto, nombre: str, *, construir, guardar, clave: str,
                     tiling=None, seleccion=None, frente: str = "") -> None:
    """Guarda la corrida de un modal en el log del proyecto.

    Es el mismo formulario para los cuatro: sin fecha y sin quién la corrió el registro
    no es auditable, así que los dos son obligatorios y el núcleo aborta sin ellos.
    """
    if proyecto is None:
        st.caption(
            "Sin proyecto abierto esta corrida NO se guarda: al cerrar la pestaña se "
            "pierde. Actívalo en la barra lateral."
        )
        return
    # LA CONFIRMACION SOBREVIVE AL RERUN. Se guarda aquí y se pinta en el repintado de
    # después de `st.rerun()`; sin esto habría que elegir entre enseñar el mensaje y
    # refrescar la página, y hacen falta las dos cosas.
    ranura = f"{clave}_guardada_{nombre}"
    hecho = st.session_state.pop(ranura, None)
    if hecho is not None:
        # EL AVISO FLOTANTE ES LO QUE HACE VISIBLE EL GUARDADO, y no es un adorno.
        # Guardar repinta la página entera —hace falta: la tabla, el semáforo y las
        # tarjetas se pintan ARRIBA de este formulario—, y el repintado deja al usuario
        # al principio de la página mientras la confirmación se pinta aquí, al final del
        # modal, donde ya no está mirando. Reportado el 2026-09-07 como «se reinicia
        # todo y hay que empezar de nuevo»: la corrida SÍ se había guardado, y la única
        # señal de que había pasado algo quedaba fuera de la pantalla. El `toast` flota
        # sobre la página y se ve caiga donde caiga el scroll; el banner se queda porque
        # es el que se lee al volver.
        st.toast(hecho["texto"], icon="✅" if hecho["verde"] else "⚠️")
        (st.success if hecho["verde"] else st.warning)(hecho["texto"])
    columnas = st.columns([2, 2, 3])
    with columnas[0]:
        # La fecha de una corrida que se guarda AHORA es hoy, asi que el calendario
        # viene con hoy puesto y se cambia si la corrida es de otro dia. Tecleada se
        # equivoca en silencio, y ante un `run_id` repetido la salida falsa era
        # justamente cambiarla (errata nº 48).
        fecha = date_text(
            st.date_input(
                "Fecha", value="today", key=f"{clave}_gf_{nombre}",
                format="YYYY-MM-DD", help=DATE_PICKER_NOTE,
            )
        )
    with columnas[1]:
        quien = st.text_input("Quién la corrió", "", key=f"{clave}_gq_{nombre}")
    with columnas[2]:
        if st.button("Guardar en el proyecto", key=f"{clave}_gb_{nombre}"):
            # QUE VEREDICTOS CAMBIA. «Guardada en el log» se lee como «hecho», y
            # durante dias fue un guardado que no cambiaba ninguno porque nadie
            # consultaba el almacen. O la confirmacion dice que cambio, o dice que no
            # cambio nada — y el CERO es la señal que faltaba.
            antes = load_stores(proyecto)
            try:
                guardar(proyecto, construir(fecha, quien))
            except (ShmirDesignError, ValueError, OSError) as exc:
                # rule2-ok: frontera de la interfaz. Nada se guarda y se dice por qué.
                st.error(f"**PARA** — {exc}")
                # Y LO QUE SIGUE FALTANDO, aquí y no en la tarjeta del frente. El
                # aborto por fichero repetido dice que no hay nada nuevo que guardar;
                # quien lo suelta estaba intentando cubrir a alguien. Se leyó como «no
                # te deja seguir» (2026-09-07), y es lo que se lee siempre de un aborto
                # que no nombra la salida. Principio nº 47: la salida va donde está el
                # bloqueo. Lo decide `presentation`, no esta página (regla 6).
                if frente and tiling is not None and seleccion is not None:
                    # EN UN `except` NO SE PUEDE LLAMAR A ALGO QUE PUEDA FALLAR sin
                    # recogerlo: una excepcion lanzada aqui dentro se propaga, se lleva
                    # `main()` por delante y borra la pagina POR DEBAJO del mensaje que
                    # se acaba de pintar — o sea, borra la salida que este bloque existe
                    # para dar. Es la errata nº 137 en el propio arreglo de la nº 135.
                    try:
                        pendiente = pending_after_duplicate(
                            tiling, seleccion, species=nombre, front=frente,
                            stores=load_stores(proyecto),
                        )
                    except (ShmirDesignError, ValueError, OSError) as otro:
                        # rule2-ok: frontera de la interfaz, y DENTRO de un except. El
                        # aborto principal ya esta dicho; esto es el añadido, asi que se
                        # dice que no se ha podido calcular y no se pierde lo de arriba.
                        st.caption(
                            f"(No se ha podido calcular qué falta de este frente: "
                            f"{otro})"
                        )
                    else:
                        if pendiente["texto"]:
                            (st.warning if pendiente["activo"] else st.caption)(
                                pendiente["texto"]
                            )
            else:
                if tiling is None or seleccion is None:
                    resumen = {
                        "verde": True, "texto": "Guardada en el log del proyecto.",
                    }
                else:
                    resumen = verdicts_changed(
                        tiling, seleccion, species=nombre,
                        before=antes, after=load_stores(proyecto),
                        front=frente,
                    )
                    resumen = {
                        "verde": bool(resumen["con_veredicto"]),
                        "texto": resumen["texto"],
                    }
                st.session_state[ranura] = resumen
                # Y SE REPINTA LA PAGINA ENTERA. La tabla, el semáforo y las tarjetas se
                # pintan ARRIBA de este formulario, o sea ANTES en el mismo script: en el
                # rerun que guarda la corrida siguen enseñando el estado de antes de
                # guardarla. Sin este `rerun`, quien acaba de subir una corrida ve
                # «guardada» y la página sin cambiar — y concluye, con razón, que no se ha
                # recogido. Es la última pieza de la errata nº 54.
                st.rerun()



def _guardar_seleccion(proyecto, seleccion, nombre: str, *,
                       configuracion=None) -> None:
    """La selección manual, al log. Antes se recalculaba en pantalla y se perdía."""
    if proyecto is None:
        return
    st.markdown("**Guardar la selección en el proyecto**")
    nota_guardada = saved_selection_note(
        selected_starts(proyecto), selection=seleccion
    )
    if nota_guardada:
        st.caption(nota_guardada)
    # ¿LA CONFIGURACION DE AHORA ES LA QUE PRODUJO LO GUARDADO? Se DERIVA comparando
    # huellas, igual que `insumos.obsoleta`. Los ajustes NO se restauran al reabrir —eso
    # daria dos fuentes de verdad en la barra lateral— asi que decirlo es la mitad del
    # trato.
    deriva = selection_configuration_state(proyecto, actual=configuracion)
    (st.warning if deriva["estado"] == "CAMBIADA" else st.caption)(deriva["texto"])
    columnas = st.columns([2, 2, 3])
    with columnas[0]:
        # La seleccion se decide AHORA, asi que el calendario viene con hoy.
        fecha = date_text(
            st.date_input(
                "Fecha", value="today", key=f"sel_fecha_{nombre}",
                format="YYYY-MM-DD", help=DATE_PICKER_NOTE,
            )
        )
    with columnas[1]:
        quien = st.text_input("Quién", "", key=f"sel_quien_{nombre}")
    with columnas[2]:
        if st.button("Guardar selección", key=f"sel_btn_{nombre}"):
            try:
                save_selection(
                    proyecto,
                    starts=chosen_starts(seleccion),
                    date=fecha, by=quien,
                    # LA CONFIGURACION VA ATADA AL PANEL, no guardada al lado: sin la
                    # huella, cambiar un umbral y volver a diseñar sin guardar seleccion
                    # nueva deja el panel de la pantalla sin corresponder a lo
                    # registrado y NADA lo dice (errata nº 92).
                    configuration=configuracion,
                )
            except (ShmirDesignError, ValueError, OSError) as exc:
                # rule2-ok: frontera de la interfaz, el motivo se enseña entero.
                st.error(f"**PARA** — {exc}")
            else:
                st.success("Guardada. Una nueva no pisa la vieja: la sucede.")



def _panel_deposito(tipo: str, nombre: str, *, clave: str) -> list[dict]:
    """Lo que el DEPOSITO ya tiene para esta corrida, en vez de volver a preguntarlo.

    Los cuatro modales llaman aqui. Que ficheros consume cada corrida lo declara
    `insumos.CONSUMIDOS` por ROL, y la lectura entera pasa por
    `deposito.read_deposit`: la pagina no abre el manifiesto ni calcula ningun md5
    (regla 6). Si cada modal lo abriera por su cuenta, el quinto se quedaria fuera sin
    que nadie lo note — la leccion de `offtarget_seed`.

    Devuelve las filas para que el modal sepa que sigue faltando; la SUBIDA solo se
    ofrece donde `ofrecer_subida` lo diga.

    **LEER EL DEPOSITO NO PUEDE TUMBAR LA PAGINA** (2026-09-09). Un fichero requerido sin
    linea en el manifiesto —el estado NORMAL de un deposito a medias, que es justo lo que
    este panel existe para enseñar— hacia subir un `KeyError` hasta `main()`, que recoge
    `ShmirDesignError`, y con el se iba todo lo de abajo: los modales, las descargas y el
    paso 5 (errata nº 137). La causa esta arreglada donde tocaba —`Manifest.entry` lanza
    el error del proyecto y `read_deposit` pregunta con `find`— y esta frontera es el
    mecanismo: un panel que falla se queda en SU sitio y dice por que, en vez de borrar la
    pagina por debajo.
    """
    try:
        filas = deposit_for_run(tipo, species=nombre, directory=reference_dir())
    except (ShmirDesignError, OSError) as exc:
        # rule2-ok: FRONTERA de la interfaz. El motivo sale ENTERO y sin degradar —no se
        # traga nada, se enseña— y lo que se gana es que el resto de la pagina siga
        # pintandose. Los tipos van CONCRETOS, que es la regla 2: aqui abajo hay lectura
        # de ficheros (`OSError`) y del manifiesto (`ShmirDesignError`), y desde hoy
        # `Manifest.entry` lanza el del proyecto en vez de un `KeyError` pelado — o sea
        # que la lista se puede acertar porque el tipo ajeno se corrigio en su sitio, no
        # porque aqui se capture todo.
        st.error(
            f"**PARA** — no se ha podido leer el depósito para esta corrida: {exc}"
        )
        st.caption(
            "El resto de la página sigue: esto es lo que el depósito tiene declarado, no "
            "un veredicto. Si falta un fichero, se sube en «Ficheros de referencia»."
        )
        return []
    nota = deposit_note(tipo)
    if nota:
        st.caption(nota)
        return filas
    st.markdown("**Del depósito** — ya está declarado, no hay que volver a escribirlo")
    for fila in filas:
        (st.warning if fila["avisa"] else (st.caption if fila["presente"] else st.info))(
            fila["texto"]
        )
        for campo in fila["procedencia_declarada"]:
            st.caption(f"· {campo['campo']}: {campo['valor']}")
        # LA SALIDA VA DONDE APARECE EL PROBLEMA. El modal aborta por los cuatro campos
        # y hasta hoy sólo decía dónde estaba la caja para declararlos — en el gestor,
        # que es otro paso y está más abajo. Un aviso que nombra el paso correcto sigue
        # siendo un aviso: hay que ir a buscarlo, y quien está aquí está bloqueado aquí.
        # Es la misma caja (`_declarar_procedencia`), no una segunda: dos formularios
        # para lo mismo acabarían escribiendo cosas distintas.
        _declarar_procedencia(fila, reference_dir())
    return filas


def _selector_de_alcance(seleccion, nombre: str, *, tipo: str, clave: str,
                         unidades=None):
    """A cuántos candidatos se pregunta. Devuelve los `starts` elegidos.

    NO cambia la selección: el panel sigue siendo el panel, con sus cuotas. Lo que cambia
    es el alcance de ESTA corrida. Bajar el espaciado para tener un panel mayor es otra
    decisión, con su coste en independencia entre apuestas.

    Las opciones, su recuento y su coste los monta `presentation.scope_rows` (regla 6).
    Donde el coste NO está medido, la etiqueta lo dice: un número inventado es peor que
    «no lo sé», porque quien lo lee lo trata como una medida.
    """
    filas = scope_rows(seleccion, kind=tipo, units=unidades)
    elegida = st.radio(
        "Alcance",
        options=filas,
        format_func=lambda f: f["etiqueta"],
        key=f"{clave}_alcance_{nombre}",
        horizontal=True,
        help="El panel es el defecto. Preguntar por todos los sitios no cambia el panel.",
    )
    (st.caption if elegida["coste_medido"] else st.warning)(elegida["coste"])
    return elegida["starts"]


def _modal_blast(seleccion, nombre: str, proyecto=None, tiling=None) -> None:
    """El modal de especificidad. NO decide nada: todo viene de `presentation`.

    La pagina no ordena, no marca en rojo y no elige ningun estado — recibe filas con un
    booleano `modificado` y avisos con un booleano `bloquea`. Si aqui empieza a haber una
    condicion sobre datos, se mueve a `presentation.py` (regla 6).
    """
    if not st.checkbox(
        f"Especificidad (BLAST) — {nombre}",
        key=f"blast_{nombre}",
        help=(
            "Prepara la consulta y recoge el resultado. Este software NO lanza el "
            "BLAST: el navegador no puede llamar a NCBI (CORS) y el backend no tiene "
            "red saliente."
        ),
    ):
        return

    st.caption(blast_executor_text())
    st.caption(BLAST_MODAL_NOTE)

    _panel_deposito("corrida_blast", nombre, clave="blast")

    # ANTES de nada, no despues de guardar: detras de este modal hay una descarga de
    # decenas de GB y horas de BLAST. `presentation` decide (regla 6).
    for aviso in blast_readiness(species=nombre, directory=reference_dir()):
        (st.error if aviso["bloquea"] else st.warning)(aviso["texto"])

    # LA CASILLA «Sólo los del panel» ESTABA INERTE y se ha ido: las filas salían ya sólo
    # del panel y todas llevaban `panel: True` escrito, así que no filtraba nada. Un
    # control que no se distingue de uno que funciona es la errata nº 32. Lo que hace
    # falta de verdad —preguntar por más candidatos— es el alcance, y ahora está.
    alcance = _selector_de_alcance(
        seleccion, nombre, tipo="corrida_blast", clave="blast"
    )
    filas = blast_candidate_rows(seleccion, species=nombre, starts=alcance)
    todos = st.checkbox("Todos", key=f"blast_todos_{nombre}", value=True)
    guias = st.checkbox("Guías", key=f"blast_guias_{nombre}", value=True)
    pasajeras = st.checkbox("Pasajeras", key=f"blast_pas_{nombre}", value=True)

    marcados = []
    for fila in filas:
        if st.checkbox(
            f"{fila['etiqueta']}  asim {fila['asimetria']}  {fila['veredicto']}"
            + ("  · panel" if fila["panel"] else ""),
            key=f"blast_c_{nombre}_{fila['start']}",
            value=todos,
        ):
            marcados.append(fila["start"])

    st.subheader("Ajustes")
    valores = {}
    for ajuste in blast_setting_rows(blast_defaults_for(nombre)):
        etiqueta = ajuste["ajuste"]
        if ajuste["modificado"]:
            etiqueta = f":red[{etiqueta}]"
        valores[ajuste["ajuste"]] = st.text_input(
            etiqueta,
            value=ajuste["valor"],
            key=f"blast_s_{nombre}_{ajuste['ajuste']}",
            help=f"por defecto: {ajuste['por_defecto']}",
        )

    params = blast_params_from_form(valores)
    for fila in blast_setting_rows(params):
        if fila["modificado"]:
            st.markdown(
                f":red[**{fila['ajuste']} = {fila['valor']}**] "
                f"(por defecto {fila['por_defecto']})"
            )

    for aviso in blast_warnings(params):
        (st.error if aviso["bloquea"] else st.warning)(aviso["texto"])

    # EL NOMBRE LO PONE `output_name`, NO UNA f-STRING. `nombre` es el nombre CIENTÍFICO
    # que pone el desplegable, así que aquí salía `Homo sapiens_consulta.fasta` — y esta
    # misma línea es una orden PARA PEGAR EN UNA CONSOLA, donde el espacio la parte en
    # dos argumentos: medido, `blastn` recibía `-query Homo`.
    ruta = output_name(nombre, "consulta.fasta")
    st.code(
        blast_command_text(
            params, query_path=ruta, out_path=output_name(nombre, "blast.tsv")
        )
    )

    if marcados and (guias or pasajeras):
        consulta = blast_query(
            seleccion, species=nombre, starts=tuple(marcados),
            guides=guias, passengers=pasajeras,
        )
        st.caption(consulta.describe())
        st.download_button(
            "Descargar el FASTA de consulta",
            data=consulta.text,
            file_name=ruta,
            key=f"blast_dl_{nombre}",
        )
        _segunda_via(consulta.text, nombre=ruta, clave=f"blast_{nombre}")
        # SIN PROYECTO NO SE ACEPTA EL FICHERO. Antes se aceptaba y se avisaba en gris de
        # que no se guardaba nada — detras de este fichero hay una descarga de decenas de
        # GB y una corrida de horas, asi que dejarlo soltar era una trampa (errata nº 42).
        veredicto = upload_allowed(proyecto)
        if not veredicto["permitido"]:
            st.error(veredicto["motivo"])
            return
        subido = st.file_uploader(
            "Soltar aquí el resultado (-outfmt 6)",
            key=_clave_de_subida(f"blast_up_{nombre}"),
            help=(
                "Se valida contra el md5 del FASTA de consulta y contra los nombres del "
                "panel antes de almacenarse. Un resultado de otra corrida se rechaza."
            ),
        )
        _boton_de_quitar(f"blast_up_{nombre}", subido)
        if subido is not None:
            # LA PROCEDENCIA DE LA CORRIDA, que es fecha, quien y parametros — y el md5
            # de la consulta, que la app genero. Los TRES campos de la base ya NO se
            # teclean: son procedencia del FICHERO y salen del deposito.
            st.markdown("**Procedencia de la corrida** — sin ella no hay veredicto")
            md5_declarado = st.text_input(
                "md5 del FASTA de consulta", "", key=f"blast_md5_{nombre}"
            )
            remota = st.checkbox(
                "Fue `-remote` (exploración, NUNCA veredicto)", key=f"blast_rm_{nombre}",
                help="La base de NCBI cambia entre corridas, así que un resultado remoto "
                     "no es reproducible y no cierra el frente.",
            )
            base = blast_database_from_deposit(
                species=nombre, directory=reference_dir(), remote=remota
            )
            st.caption(base["texto"])
            # LOS DOS CAMPOS DE LA BASE, cuando NO se han podido derivar (2026-09-09).
            # Con el fichero en el deposito salen de su linea y no se preguntan (errata
            # nº 62), y eso no se toca. Lo que faltaba es el OTRO estado —la base no
            # esta en el deposito y la corrida es valida igual—, que aqui es el caso
            # NORMAL: el BLAST corre fuera y una base de RefSeq de verdad no cabe en el
            # escaner por ventana. Sin estas dos casillas, `BlastDatabase` abortaba
            # pidiendo lo que la pantalla no daba: un bucle sin salida (principio nº 47).
            if base["pedir"]:
                st.warning(base["aviso"])
                base = dict(base)
                base["version"] = st.text_input(
                    f"Versión / procedencia de `{base['nombre']}`",
                    value=str(base["version"]),
                    key=f"blast_dbver_{nombre}",
                    help="De dónde salió y cuándo: ensamblaje, ruta de descarga, fecha "
                         "y número de secuencias. Es lo que permite repetirla.",
                )
                base["md5"] = st.text_input(
                    f"md5 de `{base['nombre']}`",
                    value=str(base["md5"]),
                    key=f"blast_dbmd5_{nombre}",
                    help="El del FASTA con el que se construyó la base "
                         "(`md5sum`/`Get-FileHash`).",
                )
            _guardar_corrida(
                proyecto, nombre,
                construir=lambda fecha, quien: blast_run_from_upload(
                    raw=_read_upload(subido), query=consulta, params=params,
                    declared_query_md5=md5_declarado,
                    panel_names=consulta.names,
                    database=base,
                    date=fecha, uploaded_by=quien,
                ),
                guardar=save_blast_run, clave="blast", frente="especificidad",
                tiling=tiling, seleccion=seleccion,
            )
    else:
        st.info(
            "Marca al menos un candidato y guía o pasajera para generar la consulta."
        )


def _modal_seed(seleccion, nombre: str, maduros, proyecto=None,
                *, tiling=None) -> None:
    """Colision de seed. Este SI ejecuta: es subcadena contra `mature.fa`.

    Como el de BLAST, la pagina no decide nada: recibe filas con `modificado`, `fijo` y
    `comparte`, y bloques con `activo`. Toda la logica esta en `presentation.py`.
    """
    if not st.checkbox(
        f"Colisión de seed — {nombre}",
        key=f"seed_{nombre}",
        help=(
            "Búsqueda de subcadena contra mature.fa, que ya está cargado y verificado. "
            "No hay red de por medio ni comando que copiar."
        ),
    ):
        return

    _panel_deposito("corrida_seed", nombre, clave="seed")
    st.caption(seed_source_text(maduros))

    st.subheader("Lo que se va a comparar")
    _tabla(
        seed_preview_rows(seleccion, species=nombre, params=SEED_DEFAULTS),
        hide_index=True, nombre="seed_preview_rows.tsv", clave="tb_seed_preview_rows")
    st.caption(
        "Las filas con algo en «comparte» tienen el mismo heptámero: no son dos "
        "apuestas independientes en este eje."
    )

    valores = {}
    st.subheader("Ajustes")
    for ajuste in seed_setting_rows(SEED_DEFAULTS):
        if ajuste["fijo"]:
            st.caption(f"{ajuste['ajuste']} = {ajuste['valor']} (fijo)")
            continue
        valores[ajuste["ajuste"]] = st.selectbox(
            ajuste["ajuste"],
            options=ajuste["opciones"],
            # POR QUÉ OPCIÓN SE ABRE, y lo decide `presentation` (regla 6). Sin esto
            # `st.selectbox` abre por la PRIMERA, y el orden alfabético dejaba la
            # ventana en `2-7` y el nivel en `nucleo` — ninguno de los dos declarado
            # (errata nº 151).
            index=ajuste["indice"],
            key=f"seed_s_{nombre}_{ajuste['ajuste']}",
            help=f"por defecto: {ajuste['por_defecto']}",
        )

    params = seed_params_from_form(valores)
    for fila in seed_setting_rows(params):
        if fila["modificado"]:
            st.markdown(
                f":red[**{fila['ajuste']} = {fila['valor']}**] "
                f"(por defecto {fila['por_defecto']})"
            )

    # CONTRA LOS MADUROS DE QUIEN. Con un fondo genetico declarado son DOS corridas —el
    # `mmu-` mide el experimento en el Tg650 y el `hsa-` mide al paciente— y no se
    # funden (`species.WHY_TWO_MIRNA_SETS`). El selector existe para que se VEA que
    # falta la segunda: sin el, correr una y ver el frente sin cerrar no dice que falta.
    ejes = seed_axis_options(species=nombre)
    elegido = ejes[0] if ejes else None
    if len(ejes) > 1:
        st.subheader("Contra qué maduros")
        st.caption(WHY_TWO_MIRNA_SETS)
        st.caption(MIRNA_AXIS_IS_ONE_FILE)
        elegido = st.selectbox(
            "Organismo de esta corrida",
            options=ejes,
            format_func=lambda o: o["etiqueta"],
            key=f"seed_eje_{nombre}",
        )
    if elegido is None:
        st.warning(
            seed_axis_missing_text(nombre)
        )
        return
    eje = str(elegido["organismo"])

    starts = _selector_de_alcance(
        seleccion, nombre, tipo="corrida_seed", clave="seed"
    )
    # SE NIEGA ANTES DE CALCULAR, no despues. Calculaba, pintaba, y avisaba con un
    # `st.caption` —el elemento mas silencioso que hay— justo detras de un resultado:
    # quien lo pasa por alto cierra la pestaña y pierde el trabajo sin enterarse. El
    # modal de BLAST ya lo hacia asi, y esa es la forma correcta.
    permiso = run_allowed(proyecto)
    if not permiso["permitido"]:
        st.error(permiso["motivo"])
        return
    # La HUELLA del panel y los ajustes. Ver `WHY_A_RUN_FINGERPRINT`: sin ella, cambiar
    # la selección o un ajuste dejaba en pantalla el resultado viejo y lo ofrecía para
    # guardar — una corrida con una procedencia que no era la suya.
    # EL EJE ENTRA EN LA HUELLA. Sin el, cambiar de organismo dejaria en pantalla el
    # resultado del anterior y lo ofreceria para guardar — una procedencia falsa.
    #
    # Aqui ponia `fondo`, que es una variable del modal de off-targets: se copio con el
    # eje de transcriptoma el 2026-09-09 y en ESTE modal no existe, asi que abrirlo
    # lanzaba un `NameError` que se llevaba la pagina por delante desde ahi hacia abajo.
    # No lo vio ningun test porque `AppTest` no puede llegar al estado DISEÑADO — el
    # hueco ya declarado en `data/estados.toml`. Errata nº 158.
    huella = run_fingerprint(tuple(starts), params, eje)
    if st.button(
        f"Buscar colisiones — {nombre} contra {elegido['prefijo']}",
        key=f"seed_go_{nombre}_{eje}",
    ):
        # El scan se guarda en `session_state` para que sobreviva al rerun que provoca
        # el boton de guardar. Es ESTADO, no una decision: la pagina sigue sin decidir.
        # LA CLAVE LLEVA EL EJE: con una sola, la corrida `mmu-` pisaria en pantalla a
        # la `hsa-` recien hecha y la ofreceria para guardar con el otro nombre.
        st.session_state[f"seed_scan_{nombre}_{eje}"] = (huella, seed_run(
            seleccion, mature=maduros, params=params, species=nombre,
            starts=tuple(starts), guides=True, passengers=True, organism=eje,
        ))
    # La pagina NO decide si lo cacheado sirve: lo decide `cached_run`. Estaba aqui,
    # copiado en los dos modales, y por tanto sin test y pudiendo divergir.
    cacheado = cached_run(st.session_state.get(f"seed_scan_{nombre}_{eje}"), huella)
    scan = cacheado["resultado"]
    if cacheado["caducado"]:
        st.info(cacheado["aviso"])
    if scan is not None:
        destacados = seed_highlights(scan)
        if destacados["eje"]["activo"]:
            st.info(destacados["eje"]["texto"])
        st.warning(destacados["tasa_base"]["texto"])
        if destacados["union"]["activo"]:
            st.caption(destacados["union"]["texto"])
        if destacados["mir30"]["activo"]:
            st.error(destacados["mir30"]["texto"])
        st.info(destacados["pasajeras"]["texto"])
        _tabla(seed_result_rows(scan), hide_index=True, nombre="seed_result_rows.tsv", clave="tb_seed_result_rows")
        bloque_seed = scan.export_block()
        # EL EJE VA EN EL NOMBRE DEL FICHERO: dos corridas del mismo panel producen dos
        # bloques distintos, y con un nombre unico el segundo pisa al primero en la
        # carpeta de descargas sin decir nada (principio nº 35).
        nombre_seed = output_name(nombre, f"colision_seed_{eje}.txt")
        st.download_button(
            "Descargar el bloque para el documento",
            data=bloque_seed,
            file_name=nombre_seed,
            key=f"seed_dl_{nombre}_{eje}",
        )
        _segunda_via(bloque_seed, nombre=nombre_seed, clave=f"seed_{nombre}_{eje}")
        _guardar_corrida(
            proyecto, nombre,
            construir=lambda fecha, quien: seed_run_from_scan(
                scan, date=fecha, ran_by=quien
            ),
            guardar=save_seed_run, clave="seed", frente="seed_colision",
            # QUE VEREDICTOS CAMBIA, tambien aqui. Sin `tiling` y `seleccion` la
            # confirmacion era un «Guardada en el log» plano, y el CERO —que es la señal
            # de que el guardado no ha movido nada— no se veia en tres de los cuatro
            # modales. Ahora hay columnas a las que apuntar (`STORE_FOR_FRONT`).
            tiling=tiling, seleccion=seleccion,
        )

    hueco = seed_load_placeholder(None, species=nombre)
    st.warning(hueco["texto"])



def _panel_controles(seleccion, nombre: str, tiling, diana: str) -> None:
    """Los dos controles del experimento y los seis brazos.

    La pagina NO decide nada aqui: elige `control_panel` que candidato se controla, con
    que ficheros y que columnas salen (regla 6). Lo unico que vive en esta funcion es
    que widget se pinta.

    Va detras de los resultados y no en un paso propio porque un control se construye
    SOBRE un candidato: sin panel no hay nada que controlar.
    """
    if not has_selection(seleccion):
        return
    with st.expander(f"Controles del experimento — {nombre}"):
        opciones = control_choices(seleccion)
        etiqueta_de = {o["inicio"]: o["etiqueta"] for o in opciones}
        elegido = st.selectbox(
            "¿Para qué candidato?",
            options=[o["inicio"] for o in opciones],
            format_func=lambda inicio: etiqueta_de[inicio],
            key=f"ctrl_sitio_{nombre}",
            help=(
                "Las dos construcciones se derivan de LA GUÍA de ese candidato, así que "
                "cambiarlo las cambia enteras. Cualquiera del panel vale: la elección "
                "es tuya."
            ),
        )
        st.markdown("**Los seis brazos** — aviso, no impedimento")
        marcados = st.multiselect(
            "Brazos que vas a montar",
            options=[fila["brazo"] for fila in arms_rows()],
            default=[fila["brazo"] for fila in arms_rows()],
            key=f"ctrl_brazos_{nombre}",
        )
        aviso = arms_warning(marcados)
        if aviso is not None:
            st.error(aviso["texto"])
        _tabla(arms_rows(marcados), hide_index=True, nombre="arms_rows.tsv", clave="tb_arms_rows")

        if not st.button(
            f"Construir los controles de {etiqueta_de[elegido]}",
            key=f"ctrl_ir_{nombre}",
        ):
            st.caption(
                "No se construye nada al abrir el panel: cada construcción pliega "
                "horquillas y eso tarda. El botón es el que pide el trabajo."
            )
            return
        panel = control_panel(
            seleccion, start=elegido, target=diana,
            target_label=f"3'UTR de {nombre}", species=nombre,
            mature=getattr(tiling, "mature", None),
            transgene_db=getattr(tiling, "transgene_db", None),
        )
        for texto in panel["avisos"]:
            st.warning(texto)
        st.markdown(f"**shmiR scrambled** — derivado de {panel['origen']}")
        _tabla(panel["scrambled"], hide_index=True, nombre="shmir_scrambled.tsv", clave="tb_shmir_scrambled")
        st.markdown("**shmiR con la seed rota** — las DOS versiones")
        _tabla(panel["comparacion"], hide_index=True, nombre="scrambled_vs_original.tsv", clave="tb_scrambled_vs_original")
        for cambios, filas in panel["seed_mismatch"].items():
            st.caption(f"{cambios} cambios")
            _tabla(filas, hide_index=True, nombre="seed_mismatch.tsv", clave="tb_seed_mismatch")
        for ficha in panel["fichas"]:
            st.code(ficha, language="text")




def _modal_empalme(seleccion, nombre: str, diana: str, casete, proyecto=None,
                   *, tiling=None) -> None:
    """CUARTO modal: predicción de sitios de splicing sobre el cassette montado.

    Es distinto de los otros tres en dos cosas, y las dos se pintan aquí arriba:

    1. **La unidad no es el candidato**: es el par candidato × intrón. Diez candidatos y
       tres intrones son treinta consultas.
    2. **SpliceAI no fue entrenado para esto**, así que sus puntuaciones absolutas no son
       interpretables y lo único que vale es la comparación relativa contra el donante
       legítimo del mismo intrón. Eso va ANTES del botón, no al pie.

    La página sigue sin decidir nada: recibe filas con `avisa`, bloques con `activo` y
    textos ya montados.
    """
    if not st.checkbox(
        f"Predicción de sitios de splicing — {nombre}",
        key=f"sp_{nombre}",
        help=(
            "Sobre el cassette montado, no sobre la guía. Desempate y alerta, nunca "
            "filtro: no puede excluir a ningún candidato."
        ),
    ):
        return

    # Los avisos van ARRIBA. Ninguno es opcional.
    for aviso in splice_warning_rows():
        st.warning(aviso["texto"])

    st.caption("**Intrones del registro.** La unidad de este modal es el par candidato × intrón.")
    for fila in splice_intron_rows():
        if fila["estado"] is FilterState.PASS:
            st.write(f"✅ **{fila['intron']}** — {fila['descripcion']}")
        else:
            st.write(f"⬜ **{fila['intron']}** — NOT_RUN. {fila['motivo']}")
            with st.expander(f"Cómo se resuelve «{fila['intron']}»"):
                st.caption(obtencion_rows(fila["ficha"], species=nombre)["texto"])

    # La GEOMETRIA de cada intron: el desglose pieza a pieza y donde cabe el modulo.
    # Va aqui porque es lo que hay que mirar ANTES de montar nada — un total que nadie
    # puede descomponer escondia 65 nt de espaciadores de novo, y el sitio de insercion
    # no se emitia en ninguna parte. La pagina no calcula: pide el texto ya montado.
    with st.expander("Geometría de los intrones — desglose y sitio de inserción"):
        st.code(intron_geometry_text(), language=None)

    # LA COMPARACION DE LAS DOS ARQUITECTURAS, que es lo que decide que se sintetiza.
    # NO va colapsada y NO vive solo aqui: entra tambien en el informe descargable
    # (principio nº 23). La pagina no la formatea — la monta `presentation`.
    st.code(intron_architecture_note(), language=None)

    # La variante que la app DISEÑA, para esta guía. Se enseña aquí porque es donde se
    # decide con qué intrón se consulta: uno que se propone y nadie ve no existe.
    with st.expander("Variante propuesta — mvm_sin_criptico", expanded=False):
        # EL DESEMPATE, RESUELTO POR CANDIDATO. Antes sólo se enseñaba la propuesta del
        # PRIMER elegido, y `apply_tiebreak` —la regla, que existe desde que se tomó la
        # decisión— no la aplicaba nadie: novena vez del patrón, la capacidad escrita y
        # el consumidor sin cablear.
        #
        # La columna `empate` sale aunque el resultado repita en los diez: es lo único
        # que dirá algo el día que entre un candidato que NO empate.
        _tabla(variant_rows(seleccion), width="stretch", nombre="variant_rows.tsv", clave="tb_variant_rows")
        st.text(variant_proposal_for(seleccion))

    disponibles = [f["intron"] for f in splice_intron_rows() if f["estado"] is FilterState.PASS]
    elegidos = st.multiselect(
        "Intrones a consultar", disponibles, default=disponibles,
        key=f"sp_intrones_{nombre}",
    )
    if not elegidos:
        st.info("Elige al menos un intrón: sin intrón no hay cassette que montar.")
        return

    # EL ALCANCE VA DESPUES DE ELEGIR LOS INTRONES, y no es colocación: aquí la unidad es
    # el par candidato × intrón, así que el recuento no se puede montar sin saber cuántos
    # intrones se van a consultar. Derivarlo del registro anunciaría pares que nadie ha
    # pedido.
    starts = _selector_de_alcance(
        seleccion, nombre, tipo="corrida_empalme", clave="sp", unidades=elegidos,
    )

    # El contexto exónico sale del CASETE si está cargado; si no, de las dos piezas de
    # 5 nt, que para un modelo entrenado con ventana de 10.000 es casi nada. La app lo
    # dice en vez de rellenarlo.
    contexto = st.number_input(
        # EL DEFECTO NO PUEDE SER EL QUE LA APP DESACONSEJA. Estaba en 0, y con 0 el
        # contexto son las dos piezas de 5 nt, que `context_note` llama «esencialmente
        # ningún contexto». El valor lo pone `presentation` (regla 6).
        "Contexto exónico a cada lado (nt)", min_value=0,
        max_value=SPLICE_CONTEXT_MAX, value=SPLICE_CONTEXT_DEFAULT,
        step=50, key=f"sp_ctx_{nombre}",
        help="Del casete, si está cargado. Cambia el resultado, así que viaja con la "
             "consulta. 0 = lo que dan las piezas del plásmido.",
    )
    # EL CASETE, ANTES DE MONTAR NADA. Entre este botón y subir el resultado hay una
    # corrida de SpliceAI: si el casete no es el del depósito, el resultado se rechaza al
    # volver —correctamente— pero la corrida ya está gastada (errata nº 129). La app lo
    # dice aquí, que es donde todavía sirve de algo. La decisión la toma `presentation`.
    ficha_casete = cassette_deposit_check(casete, species=nombre)
    if ficha_casete["estado"] == CASETE_NO_COINCIDE:
        st.error(f"**PARA** — {ficha_casete['motivo']}")
        return
    if ficha_casete["estado"] == CASETE_SIN_COMPROBAR:
        st.warning(ficha_casete["motivo"])
    else:
        st.caption(ficha_casete["motivo"])
    # EL TERCER EJE: el casete del depósito contra el VERSIONADO. Aviso, nunca bloqueo —
    # un depósito más nuevo es legítimo—, pero tiene que verse ANTES de gastar la
    # corrida. Es el único de los tres que ve un depósito con el fichero equivocado: los
    # otros dos comparan la misma lectura consigo misma (principio nº 52).
    if ficha_casete["versionado"]["avisa"]:
        st.warning(ficha_casete["versionado"]["motivo"])

    try:
        panel = splice_constructions(
            seleccion, species=nombre, intron_names=elegidos, scaffold=SGEP_SCAFFOLD,
            starts=starts, cassette=casete, context_nt=contexto,
        )
    except (ShmirDesignError, ValueError) as exc:
        # rule2-ok: frontera de la interfaz. El fallo se enseña entero. Aquí sólo se
        # llega si NO se pudo montar ninguna: una sola rota ya no tumba a las demás.
        st.error(f"**PARA** — {exc}")
        return
    construcciones = panel.constructions
    # LO ANUNCIADO Y LO EMITIDO SE RECONCILIAN, y el desglose va POR INTRÓN. Antes esto
    # pintaba un aviso POR PAR —diez copias del mismo motivo, que se leen como ruido— y
    # una cuenta que MENTÍA: `len(construcciones) // len(elegidos)` daba «5 candidatos»
    # con 10 construcciones y 2 intrones, y ese 5 no existió nunca (errata nº 97).
    resumen = splice_panel_summary(
        panel, introns=elegidos, candidates=len(starts),
    )
    (st.warning if resumen["parcial"] else st.caption)(resumen["texto"])
    for fila in resumen["por_intron"]:
        if fila["fallidas"]:
            st.warning(
                f"**{fila['intron']}** — 0 de {fila['emitidas'] + fila['fallidas']}: "
                f"{fila['motivo']}"
                + ("" if fila["motivos_distintos"] == 1
                   else f" (y {fila['motivos_distintos'] - 1} motivo(s) más)")
            )
    st.caption(splice_context_note(construcciones))
    _tabla(splice_construction_rows(construcciones), width="stretch", nombre="splice_construction_rows.tsv", clave="tb_splice_construction_rows")

    # EL TEXTO Y EL NOMBRE SE CALCULAN UNA VEZ y los usan los DOS caminos —el botón y
    # el bloque copiable—. Antes el botón los construía dentro de su propia llamada, así
    # que la salida alternativa habría podido pintar un contenido distinto del que
    # descarga el botón, que es la peor forma de tener dos vías.
    #
    # EL ESTADO Y LA CONVENCIÓN VAN DENTRO DEL FICHERO, no sólo en su nombre: un nombre
    # se pierde en el primer `mv` y el FASTA viaja solo. Y el ESTADO VA TAMBIÉN EN EL
    # NOMBRE, porque quien lo pasa por SpliceAI no tiene esta pantalla delante.
    texto_fasta = splice_query_text(panel, introns=elegidos, candidates=len(starts))
    nombre_fasta = splice_fasta_name(
        panel, species=nombre, introns=elegidos, candidates=len(starts),
    )
    st.download_button(
        "Descargar el FASTA de construcciones",
        texto_fasta,
        nombre_fasta,
        "text/plain",
        key=f"sp_fasta_{nombre}",
    )
    _segunda_via(texto_fasta, nombre=nombre_fasta, clave=f"sp_{nombre}")
    st.caption(splice_executor_text())
    _panel_deposito("corrida_empalme", nombre, clave="sp")

    st.subheader("Accesibilidad estructural del intrón")
    st.caption(
        "Análisis APARTE: da un número propio, no prestado de un modelo entrenado para "
        "otra cosa. Corre entero aquí."
    )
    # LAS FILAS SE CALCULAN UNA VEZ y las leen los tres —destacados, contraste y tabla—.
    # Plegar las construcciones es lo caro de este modal, y pedirlas tres veces seria
    # triplicarlo; además, tres derivaciones del mismo plegado podrían discrepar.
    filas_plegado = splice_folding_rows(
        construcciones,
        module_of=lambda c: splice_module_of(
            c, selection=seleccion, scaffold=SGEP_SCAFFOLD
        ),
    )
    # LO DESTACADO VA ARRIBA, NO EN UNA COLUMNA. Cuál es el elemento menos accesible de
    # los cuatro y en qué se separan las dos arquitecturas estaba CALCULADO y había que
    # sacarlo comparando columnas a ojo en una tabla de 22 filas. La página no agrega:
    # los textos los monta `presentation` (regla 6).
    for bloque in folding_highlights(filas_plegado).values():
        if bloque["activo"]:
            st.info(bloque["texto"])
    st.markdown("**Contraste entre arquitecturas** — más desapareado es más disponible")
    _tabla(folding_contrast_rows(filas_plegado), width="stretch", nombre="folding_contrast_rows.tsv", clave="tb_folding_contrast_rows")
    _tabla(filas_plegado, width="stretch", nombre="plegado_del_intron.tsv", clave="tb_plegado_del_intron")

    st.subheader("Subir el resultado de SpliceAI")
    veredicto = upload_allowed(proyecto)
    if not veredicto["permitido"]:
        st.error(veredicto["motivo"])
        return
    subido = st.file_uploader(
        "Resultado (TSV)", type=["tsv", "txt"],
        key=_clave_de_subida(f"sp_res_{nombre}"),
    )
    _boton_de_quitar(f"sp_res_{nombre}", subido)
    if subido is None:
        return
    crudo = _read_upload(subido)
    try:
        scan = splice_scan_from_result(crudo, constructions=construcciones)
        # LO QUE NO ENTRÓ, DICHO. SpliceAI puntúa también las posiciones del borde y al
        # traerlas a nuestra convención caen fuera de la construcción. No son sitios de
        # ella, así que no se pierde ninguna medida — pero saltárselas en silencio sería
        # peor que rechazar el fichero (errata nº 131).
        aviso_borde = splice_edge_note(crudo, constructions=construcciones)
    except (ShmirDesignError, ValueError) as exc:
        # rule2-ok: el resultado se RECHAZA entero y se dice por qué.
        st.error(f"**RECHAZADO** — {exc}")
        return
    if aviso_borde:
        st.warning(aviso_borde)

    # ¿ESTÁ GUARDADA? ARRIBA, PEGADO AL RESULTADO. El análisis se pinta completo y
    # convincente aquí, y el formulario que lo hace permanente está al final del modal,
    # después de la última tabla: es fácil darlo por hecho, y la última vez costó una
    # corrida de SpliceAI (errata nº 132). La decisión la toma `presentation`.
    guardada = run_saved_state(
        load_stores(proyecto) if proyecto is not None else None,
        front="empalme_sitios", raw=crudo,
    )
    (st.success if guardada["estado"] == GUARDADA_SI else st.warning)(guardada["texto"])

    for bloque in splice_highlights(scan).values():
        if bloque["activo"]:
            st.info(bloque["texto"])
    _tabla(splice_result_rows(scan), width="stretch", nombre="splice_result_rows.tsv", clave="tb_splice_result_rows")

    # EL HALLAZGO VA CON LAS DIEZ DELANTE. Un máximo y un mínimo no dejan ver si es una
    # sola construcción la que se sale, y eso cambia qué se hace con el dato. `None` en
    # una celda es «por debajo del umbral relativo», que no es cero.
    variables = splice_guide_dependent_rows(scan)
    if variables:
        st.subheader("Sitios que dependen de la guía")
        _tabla(variables, width="stretch", nombre="sitios_dependientes_de_la_guia.tsv", clave="tb_sitios_dependientes_de_la_guia")

    st.markdown("**La guía modula el donante legítimo**")
    st.caption(splice_modulation_note())
    _tabla(splice_modulation_rows(scan), width="stretch", nombre="splice_modulation_rows.tsv", clave="tb_splice_modulation_rows")

    st.subheader("Qué guías introducen crípticos que las otras no")
    _tabla(splice_exclusive_rows(scan), width="stretch", nombre="splice_exclusive_rows.tsv", clave="tb_splice_exclusive_rows")

    _guardar_corrida(
        proyecto, nombre,
        construir=lambda fecha, quien: splice_run_from_scan(
            scan, raw=_read_upload(subido), date=fecha, ran_by=quien,
            executor=splice_executor_text(),
        ),
        guardar=save_splice_run, clave="sp", frente="empalme_sitios",
        tiling=tiling, seleccion=seleccion,
    )


def _modal_offtarget(seleccion, nombre: str, maduros, diana: str,
                     proyecto=None, *, tiling=None) -> None:
    """Carga de off-targets por seed. El fichero NO lo tenemos: se sube aquí.

    Es el tercer modal y el que cierra `offtarget_seed`. Como los otros dos, la página
    no decide nada: recibe filas con `avisa`, `modificado` y `anomalo`, y bloques con
    `activo`. Lo que sí tiene de propio es la SUBIDA con su procedencia — sin ensamblaje
    y sin fecha de la tabla el conteo no es reproducible, y `Provenance` aborta.
    """
    if not st.checkbox(
        f"Carga de off-targets por seed — {nombre}",
        key=f"ot_{nombre}",
        help=(
            "Cuenta cuántos 3'UTR del transcriptoma llevan un sitio para esta seed. "
            "Cuatro clases separadas, con percentil contra una nula de la misma "
            "composición. Es DESEMPATE, nunca filtro."
        ),
    ):
        return

    # EL DEPOSITO PRIMERO. Este modal no lo veia: pedia soltar el fichero aunque
    # estuviera dentro, y ademas los SEIS campos de procedencia que ya se declararon al
    # subirlo. Dos copias del mismo dato, y ninguna dice cual manda.
    filas = _panel_deposito("corrida_offtarget", nombre, clave="ot")
    st.caption(offtarget_route_text(nombre))

    # CONTRA QUE CATALOGO. Con un fondo genetico declarado son DOS corridas —el murino
    # mide el experimento y el humano el paciente— y sus cifras no se suman
    # (`species.WHY_TWO_CATALOGUES`). El selector existe para que se VEA que falta la
    # segunda: sin el, contar una y ver el frente sin cerrar no dice que falta.
    opciones = offtarget_catalog_options(species=nombre, directory=reference_dir())
    elegido = opciones[0] if opciones else None
    if len(opciones) > 1:
        st.subheader("Contra qué catálogo")
        st.caption(WHY_TWO_CATALOGUES)
        elegido = st.selectbox(
            "Catálogo de esta corrida",
            options=opciones,
            format_func=lambda o: (
                f"{o['etiqueta']} — `{o['nombre']}`"
                + ("" if o["presente"] else "  ⚠ no está en el depósito")
            ),
            key=f"ot_cat_{nombre}",
        )
    if elegido is None:
        st.warning(offtarget_placeholder(None)["texto"])
        return
    fondo = str(elegido["catalogo"])

    # EL CATALOGO NO SE ABRE AQUI (2026-09-11, errata nº 160). Abrirlo es leer el
    # fichero entero, calcularle el md5, parsearlo y auditarle las isoformas — y esto se
    # ejecuta en CADA repintado, o sea en cada tecla. Con un catalogo humano eso son ~6 s
    # y ~340 MB por pulsacion. Lo que hace falta antes de correr no es el catalogo: es
    # saber CUAL es y que esta, y eso lo dice la linea del manifiesto. El fichero se abre
    # dentro del boton, que es cuando hace falta.
    resumen = offtarget_catalog_summary(
        species=nombre, directory=reference_dir(), role=str(elegido["rol"]),
    )
    if not resumen["presente"]:
        # SOLO se ofrece subida si el fichero NO esta. `presentation` lo decide.
        if not any(
            f["ofrecer_subida"] and f["nombre"] == elegido["nombre"] for f in filas
        ):
            st.warning(offtarget_placeholder(None)["texto"])
            return
        st.subheader("Subir el catálogo")
        st.caption(
            "Su procedencia se pide UNA VEZ, aquí mismo, y se queda en el manifiesto: "
            "las corridas siguientes la leen de ahí en vez de volver a preguntarla."
        )
        veredicto = upload_allowed(proyecto)
        if not veredicto["permitido"]:
            st.error(veredicto["motivo"])
            return
        # EL DEL CATALOGO ELEGIDO, no «el primero que falte»: con dos catalogos, coger
        # el primero pediria el de la diana estando en el del fondo — y lo escribiria
        # con el nombre del otro.
        fila = next(
            (f for f in filas if f["ofrecer_subida"] and f["nombre"] == elegido["nombre"]),
            None,
        )
        if fila is None:
            st.warning(offtarget_placeholder(None)["texto"])
            return
        subido = st.file_uploader(
            f"Soltar aquí `{fila['nombre']}`",
            key=_clave_de_subida(f"ot_up_{nombre}"),
            help=(
                "Se valida al recibirlo: que sea FASTA, cuántas secuencias, longitud "
                "total, md5 y si hay varias isoformas por gen. Si algo no cuadra, se "
                "rechaza y no se escribe nada."
            ),
        )
        _boton_de_quitar(f"ot_up_{nombre}", subido)
        if subido is None:
            st.warning(offtarget_placeholder(None)["texto"])
            return
        crudo = _read_upload(subido)
        for aviso in offtarget_upload_rows(crudo):
            if aviso["avisa"]:
                st.warning(f"{aviso['campo']}: {aviso['valor']}")
            else:
                st.caption(f"{aviso['campo']}: {aviso['valor']}")
        fecha = date_text(
            st.date_input(
                "Fecha de descarga", value=None, key=f"ot_f_{nombre}",
                format="YYYY-MM-DD",
                help="El día que se descargó el catálogo, no el de hoy.",
            )
        )
        origen = st.text_input("De dónde salió", "", key=f"ot_o_{nombre}")
        procedencia = _casillas_de_procedencia(fila, prefijo="ot_p")
        if st.button(f"Registrar {fila['nombre']}", key=f"ot_reg_{nombre}"):
            try:
                hecho = accept_reference_upload(
                    nombre, directory=reference_dir(), filename=fila["nombre"],
                    payload=subido.getvalue(), date=fecha,
                    origin=origen or "subido por el modal de off-targets",
                    **procedencia,
                )
            except (ShmirDesignError, ValueError, OSError) as exc:
                # rule2-ok: no se ha escrito nada y el motivo se enseña entero.
                st.error(f"**RECHAZADO** — {exc}")
            else:
                st.success(hecho["texto"])
                st.rerun()
        return

    st.success(resumen["texto"])
    # LO QUE VA A COSTAR, ANTES de pulsar. Con un catalogo humano son decenas de segundos
    # y cientos de MB: si el contenedor no tiene ese margen el proceso muere y la pagina
    # se queda en «Connecting», que NO es que la corrida siga.
    st.warning(resumen["coste"])

    st.subheader("Ajustes")
    valores = {}
    for ajuste in offtarget_setting_rows(OFFTARGET_DEFAULTS):
        if ajuste["fijo"]:
            st.caption(f"{ajuste['ajuste']} = {ajuste['valor']} (fijo)")
            continue
        valores[ajuste["ajuste"]] = st.selectbox(
            ajuste["ajuste"],
            options=ajuste["opciones"],
            # Igual que en el modal de seed (errata nº 151): la opción por la que se
            # abre la decide `presentation`, y sale del valor DECLARADO.
            index=ajuste["indice"],
            key=f"ot_s_{nombre}_{ajuste['ajuste']}",
            help=f"por defecto: {ajuste['por_defecto']}",
        )

    params = offtarget_params_from_form(valores)
    for fila in offtarget_setting_rows(params):
        if fila["modificado"]:
            st.markdown(
                f":red[**{fila['ajuste']} = {fila['valor']}**] "
                f"(por defecto {fila['por_defecto']})"
            )

    st.subheader("Lo que este número NO es")
    for limitacion in offtarget_limitation_rows():
        st.warning(
            f"**{limitacion['titulo']}** [{limitacion['direccion']}] — "
            f"{limitacion['texto']}"
        )
    st.error(offtarget_upper_bound()["texto"])

    starts = _selector_de_alcance(
        seleccion, nombre, tipo="corrida_offtarget", clave="ot"
    )
    # EL CATALOGO ENTRA EN LA HUELLA. Sin el, cambiar de catalogo dejaria en pantalla
    # el resultado del anterior y lo ofreceria para guardar — una procedencia falsa, que
    # es justo por lo que existe la huella (`WHY_A_RUN_FINGERPRINT`).
    huella = run_fingerprint(tuple(starts), params, fondo)
    permiso = run_allowed(proyecto)
    if not permiso["permitido"]:
        st.error(permiso["motivo"])
        return
    if st.button(
        f"Contar off-targets — {nombre} contra {fondo}", key=f"ot_go_{nombre}",
    ):
        # Mismo motivo que en el modal de seed: el scan tiene que sobrevivir al rerun.
        # Y con la misma HUELLA, por el mismo motivo: ver `WHY_A_RUN_FINGERPRINT`.
        #
        # AQUI, Y NO ARRIBA, es donde se abre el catalogo: leerlo entero, calcularle el
        # md5, parsearlo y auditarle las isoformas cuesta el fichero completo, y arriba
        # eso se ejecutaba en cada repintado (errata nº 160).
        with st.spinner(resumen["coste"]):
            catalogo = offtarget_catalog_from_deposit(
                species=nombre, directory=reference_dir(), role=str(elegido["rol"]),
            )
            if catalogo is None:
                st.error(offtarget_placeholder(None, species=nombre)["texto"])
                return
            st.session_state[f"ot_scan_{nombre}_{fondo}"] = (huella, offtarget_run(
                seleccion, catalog=catalogo, mature=maduros, params=params,
                species=nombre, starts=tuple(starts), guides=True, passengers=True,
                target=diana, target_label=f"3'UTR de {nombre}", background=fondo,
            ))
    # La pagina NO decide si lo cacheado sirve: lo decide `cached_run`. Estaba aqui,
    # copiado en los dos modales, y por tanto sin test y pudiendo divergir.
    cacheado = cached_run(st.session_state.get(f"ot_scan_{nombre}_{fondo}"), huella)
    scan = cacheado["resultado"]
    if cacheado["caducado"]:
        st.info(cacheado["aviso"])
    if scan is not None:
        destacados = offtarget_highlights(scan)
        st.error(destacados["limite_superior"]["texto"])
        st.warning(destacados["uso"]["texto"])
        if destacados["isoformas"]["activo"]:
            st.warning(destacados["isoformas"]["texto"])

        st.markdown("**Una columna por clase — nunca sumadas**")
        _tabla(offtarget_result_rows(scan), hide_index=True, nombre="offtarget_result_rows.tsv", clave="tb_offtarget_result_rows")
        st.caption(destacados["nula"]["texto"])

        st.markdown("**Controles biológicos** — referencia de magnitud")
        _tabla(offtarget_control_rows(scan), hide_index=True, nombre="offtarget_control_rows.tsv", clave="tb_offtarget_control_rows")
        st.caption(destacados["controles"]["texto"])

        st.markdown("**Autoconteo sobre la propia diana**")
        st.caption(WHY_THE_EXPECTED_DIFFERS)
        _tabla(offtarget_self_count_rows(scan), hide_index=True, nombre="offtarget_self_count_rows.tsv", clave="tb_offtarget_self_count_rows")
        if destacados["autoconteo"]["activo"]:
            st.error(destacados["autoconteo"]["texto"])

        bloque_ot = scan.export_block()
        nombre_ot = output_name(nombre, f"carga_offtarget_{fondo}.txt")
        st.download_button(
            "Descargar el bloque para el documento",
            data=bloque_ot,
            file_name=nombre_ot,
            key=f"ot_dl_{nombre}_{fondo}",
        )
        _segunda_via(bloque_ot, nombre=nombre_ot, clave=f"ot_{nombre}_{fondo}")
        _guardar_corrida(
            proyecto, nombre,
            construir=lambda fecha, quien: offtarget_run_from_scan(
                scan, date=fecha, ran_by=quien
            ),
            guardar=save_offtarget_run, clave="ot", frente="offtarget_seed",
            tiling=tiling, seleccion=seleccion,
        )


# LA LLAMADA VA AL FINAL DEL MODULO, y no es estilo. Streamlit ejecuta este fichero como
# `__main__`, asi que `main()` corre EN EL SITIO DONDE ESTA ESTA LINEA: todo lo que se
# defina por debajo todavia no existe. Estuvo a mitad del fichero, con los cuatro modales
# definidos despues, y la pagina reventaba con `NameError: _modal_blast` al pulsar
# Diseñar — pero solo en ese camino, que es el unico que llama a un modal.
# `tests/test_orden_del_modulo.py` lo impide.
if __name__ == "__main__":
    main()
