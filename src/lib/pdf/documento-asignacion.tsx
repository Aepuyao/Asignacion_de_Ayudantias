import {
  Document,
  Page,
  renderToBuffer,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import type { DatosPdf } from "./datos-pdf";

/*
 * PDF de la asignación (se descarga al guardarla). Usa Helvetica, que trae
 * los caracteres del español (tildes, ñ) sin cargar fuentes.
 */

const VERDE = "#0B6B52";
const AMBAR = "#B7791F";
/** Ámbar oscuro para texto: contraste de al menos 4,5:1 sobre el fondo ámbar. */
const AMBAR_TEXTO = "#7A4D0B";
const TEXTO = "#0F141A";
const SECUNDARIO = "#4A5B69";
const BORDE = "#D3DCE2";
const FONDO = "#F1F5F7";

const estilos = StyleSheet.create({
  pagina: {
    paddingTop: 36,
    paddingBottom: 48,
    paddingHorizontal: 36,
    fontFamily: "Helvetica",
    fontSize: 10,
    color: TEXTO,
  },
  titulo: { fontSize: 18, fontFamily: "Helvetica-Bold", marginBottom: 4 },
  secundario: { color: SECUNDARIO },
  tentativa: {
    marginTop: 8,
    padding: 6,
    borderWidth: 1,
    borderColor: AMBAR,
    color: TEXTO,
    backgroundColor: "#FBF1DF",
  },
  cobertura: {
    marginTop: 12,
    marginBottom: 16,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },
  barra: {
    flexGrow: 1,
    height: 8,
    backgroundColor: FONDO,
    borderWidth: 1,
    borderColor: BORDE,
  },
  seccion: { fontSize: 12, fontFamily: "Helvetica-Bold", marginBottom: 6 },
  tabla: { borderWidth: 1, borderColor: BORDE, marginBottom: 18 },
  fila: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: BORDE,
  },
  encabezado: {
    backgroundColor: FONDO,
    fontFamily: "Helvetica-Bold",
    color: SECUNDARIO,
  },
  celda: { paddingVertical: 4, paddingHorizontal: 5 },
  pie: {
    position: "absolute",
    bottom: 20,
    left: 36,
    right: 36,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 8,
    color: SECUNDARIO,
  },
});

const ANCHOS = {
  dia: "13%",
  horas: "15%",
  bloque: "9%",
  horario: "17%",
  cupos: "9%",
  ayudantes: "37%",
} as const;

function Documento({ d }: { d: DatosPdf }) {
  const c = d.cobertura;
  return (
    <Document
      title={`Asignación ${d.asignacion}`}
      author="Asignación de Ayudantías"
      language="es"
    >
      <Page size="A4" style={estilos.pagina}>
        <Text style={estilos.titulo}>{d.asignacion}</Text>
        <Text style={estilos.secundario}>
          Planilla {d.planilla} · {d.estado}
        </Text>
        {d.tentativa && (
          <Text style={estilos.tentativa}>
            Asignación tentativa: puede cambiar mientras los participantes
            marcan su disponibilidad.
          </Text>
        )}

        <View style={estilos.cobertura}>
          <Text style={{ fontFamily: "Helvetica-Bold", fontSize: 12 }}>
            {c.porcentaje} %
          </Text>
          <View style={estilos.barra}>
            <View
              style={{
                width: `${c.porcentaje}%`,
                height: "100%",
                backgroundColor: c.completa ? VERDE : AMBAR,
              }}
            />
          </View>
          <Text>
            {c.cubiertos} de {c.totales} cupos cubiertos
            {c.completa ? " · Asignación completa" : ` · faltan ${c.faltan}`}
          </Text>
        </View>

        <Text style={estilos.seccion}>Ayudantes por horario</Text>
        {d.filas.length === 0 ? (
          <Text style={[estilos.secundario, { marginBottom: 18 }]}>
            La asignación no tiene horarios.
          </Text>
        ) : (
          <View style={estilos.tabla}>
            <View style={[estilos.fila, estilos.encabezado]} fixed>
              <Text style={[estilos.celda, { width: ANCHOS.dia }]}>Día</Text>
              <Text style={[estilos.celda, { width: ANCHOS.horas }]}>
                Horas
              </Text>
              <Text style={[estilos.celda, { width: ANCHOS.bloque }]}>
                Bloque
              </Text>
              <Text style={[estilos.celda, { width: ANCHOS.horario }]}>
                Horario
              </Text>
              <Text style={[estilos.celda, { width: ANCHOS.cupos }]}>
                Cupos
              </Text>
              <Text style={[estilos.celda, { width: ANCHOS.ayudantes }]}>
                Ayudantes
              </Text>
            </View>
            {d.filas.map((f, i) => (
              <View
                key={i}
                style={[
                  estilos.fila,
                  f.faltan > 0 ? { backgroundColor: "#FBF1DF" } : {},
                ]}
                wrap={false}
              >
                <Text style={[estilos.celda, { width: ANCHOS.dia }]}>
                  {f.dia}
                </Text>
                <Text style={[estilos.celda, { width: ANCHOS.horas }]}>
                  {f.horas}
                </Text>
                <Text style={[estilos.celda, { width: ANCHOS.bloque }]}>
                  {f.bloque}
                </Text>
                <Text style={[estilos.celda, { width: ANCHOS.horario }]}>
                  {f.horario}
                </Text>
                <Text style={[estilos.celda, { width: ANCHOS.cupos }]}>
                  {f.cupos}
                </Text>
                <View style={[estilos.celda, { width: ANCHOS.ayudantes }]}>
                  {f.ayudantes.map((a, j) => (
                    <Text key={j}>{a}</Text>
                  ))}
                  {f.faltan > 0 && (
                    <Text
                      style={{
                        color: AMBAR_TEXTO,
                        fontFamily: "Helvetica-Bold",
                      }}
                    >
                      {f.faltan === 1
                        ? "Falta 1 ayudante"
                        : `Faltan ${f.faltan} ayudantes`}
                    </Text>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}

        <Text style={estilos.seccion} minPresenceAhead={40}>
          Carga por ayudante
        </Text>
        {d.ayudantes.length === 0 ? (
          <Text style={estilos.secundario}>No hay participantes.</Text>
        ) : (
          <View style={estilos.tabla}>
            <View style={[estilos.fila, estilos.encabezado]} fixed>
              <Text style={[estilos.celda, { width: "70%" }]}>Ayudante</Text>
              <Text style={[estilos.celda, { width: "30%" }]}>
                Asignadas / máximo
              </Text>
            </View>
            {d.ayudantes.map((a, i) => (
              <View key={i} style={estilos.fila} wrap={false}>
                <Text style={[estilos.celda, { width: "70%" }]}>
                  {a.nombre}
                </Text>
                <Text style={[estilos.celda, { width: "30%" }]}>
                  {a.asignadas} de {a.maximo}
                </Text>
              </View>
            ))}
          </View>
        )}
        {d.sinAyudantia.length > 0 && (
          <Text style={estilos.secundario}>
            Sin ayudantía: {d.sinAyudantia.join(", ")}.
          </Text>
        )}

        <View style={estilos.pie} fixed>
          <Text>
            {d.asignacion} · {d.generado}
          </Text>
          <Text
            render={({ pageNumber, totalPages }) =>
              `Página ${pageNumber} de ${totalPages}`
            }
          />
        </View>
      </Page>
    </Document>
  );
}

/** Genera el PDF de la asignación. */
export function generarPdfAsignacion(d: DatosPdf): Promise<Buffer> {
  return renderToBuffer(<Documento d={d} />);
}
