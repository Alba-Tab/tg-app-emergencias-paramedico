import Feather from '@expo/vector-icons/Feather'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, type Href } from 'expo-router'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { KeyboardAvoidingView, Linking, ScrollView, StyleSheet, useColorScheme, useWindowDimensions } from 'react-native'
import MapView, { Marker } from 'react-native-maps'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Paragraph, Text, XStack, YStack, useTheme, useToastController } from 'tamagui'

import { tituloDelLugar } from '@/features/incidentes/direcciones'
import { useIncidentesAbiertos } from '@/features/incidentes/incidentesAbiertos'
import { MarcadorIncidente } from '@/features/incidentes/MarcadorIncidente'
import { direccionIncidenteQuery } from '@/features/incidentes/queries'
import { MiUnidadEnDemostracion, useUnidadDibujadaAMano } from '@/features/demo/MiUnidadEnDemostracion'
import { leerPosicionActual, usePosicionActual } from '@/features/posicion/posicionActual'
import { useMarcarAtencionEnPantalla } from '@/features/resumen/incidenteEnPantalla'
import { FilaLoQueSeSabe, TarjetaLoQueSeSabe } from '@/features/resumen/TarjetaLoQueSeSabe'
import { useLectura } from '@/features/voz/useLectura'
import { ErrorApi, mensajeDeError } from '@/shared/api/cliente'
import { distanciaEnMetros, formatearDistancia, type Coordenadas, type Distancia } from '@/shared/formato/distancia'
import { CENTRO_POR_DEFECTO, DELTA_BARRIO, DELTA_CIUDAD, regionAlrededorDe } from '@/shared/mapa/region'
import { useAhora } from '@/shared/reloj/useAhora'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'
import { MantenerPresionado } from '@/shared/ui/MantenerPresionado'

import {
  incidenteDeLaAtencion,
  lugarDelTraslado,
  puntoDelTraslado,
  type Atencion,
  type Movilidad,
  type MotivoCancelacionPropio,
  type MotivoSinTraslado,
} from './api'
import { DialogoCancelar } from './DialogoCancelar'
import { DialogoDevolverTraslado } from './DialogoDevolverTraslado'
import { DialogoUnidadNoCorresponde } from './DialogoUnidadNoCorresponde'
import { EsperaDelPaciente } from './EsperaDelPaciente'
import { MarcadorDeTraslado } from './MarcadorDeTraslado'
import { PanelDeTraslado } from './PanelDeTraslado'
import { DialogoSinTraslado } from './DialogoSinTraslado'
import { BarraDeHitos, HitosEnLinea } from './HitosAtencion'
import { MenuAtencion } from './MenuAtencion'
import { TarjetaDeAtencion } from './TarjetaDeAtencion'
import { TarjetaPaciente } from './TarjetaPaciente'
import { AVISO_YA_LIBERADA } from './textos'
import {
  cancelarAtencionMutation,
  centrosSaludQuery,
  cerrarSinTrasladoMutation,
  direccionDelPuntoQuery,
  liberarMutation,
  marcarLlegadaAlHospitalMutation,
  marcarLlegadaMutation,
  marcarPacienteNoListoMutation,
  marcarRecogidaMutation,
  reconsultarTrasConflicto,
  unidadNoCorrespondeMutation,
} from './queries'

type Props = {
  paramedicoId: number
  atencion: Atencion
}

const MENSAJES_CANCELACION: Record<MotivoCancelacionPropio, string> = {
  AVERIA: 'Tu ambulancia quedó fuera de servicio.',
  NO_SE_ENCONTRO_PACIENTE: 'Tu ambulancia vuelve a estar disponible.',
  DESVIADA: 'Tu ambulancia vuelve a estar disponible.',
  RECHAZADA_POR_PARAMEDICO: 'El traslado vuelve a la cola y se le busca otra unidad.',
  OTRO: 'Tu ambulancia vuelve a estar disponible.',
}

/** Hasta qué parte del alto de la pantalla crece lo que se sabe del incidente sobre el mapa; lo que no entra se desplaza. */
const FRACCION_LO_QUE_SE_SABE = 0.3

/**
 * A partir de esta distancia al incidente, o al origen de un traslado, se recuerda cuánto falta antes de marcar la
 * llegada: el hito congela la ubicación (PB-05 R2) y no se deshace. Es solo un aviso, nunca impide marcarla.
 */
const METROS_PARA_AVISAR_LA_DISTANCIA = 200

/**
 * PB-05: la atención en curso. Cada hito congela la hora y la ubicación del momento (R2) y no se deshace, así que se
 * confirma manteniendo presionado. Lo reversible se sigue tocando.
 */
export function AtencionEnCurso({ paramedicoId, atencion }: Props) {
  const margenes = useSafeAreaInsets()
  const { height: altoPantalla } = useWindowDimensions()
  const esquema = useColorScheme() === 'dark' ? 'dark' : 'light'
  const tema = useTheme()
  const queryClient = useQueryClient()
  const toast = useToastController()
  const posicion = usePosicionActual()
  const unidadAMano = useUnidadDibujadaAMano()
  const ahora = useAhora()
  const { incidentes } = useIncidentesAbiertos()
  const [menuAbierto, setMenuAbierto] = useState(false)
  const [cancelando, setCancelando] = useState(false)
  const [devolviendo, setDevolviendo] = useState(false)
  const [cerrandoSinTraslado, setCerrandoSinTraslado] = useState(false)
  // El motivo con que se abre el cierre sin traslado cuando lo abre un botón que ya lo dice, como retirarse tras la espera.
  const [motivoSugerido, setMotivoSugerido] = useState<MotivoSinTraslado | null>(null)
  const [corrigiendoUnidad, setCorrigiendoUnidad] = useState(false)

  const llegada = useMutation(marcarLlegadaMutation(queryClient))
  const recogida = useMutation(marcarRecogidaMutation(queryClient))
  const llegadaAlHospital = useMutation(marcarLlegadaAlHospitalMutation(queryClient))
  const sinTraslado = useMutation(cerrarSinTrasladoMutation(queryClient))
  const liberacion = useMutation(liberarMutation(queryClient))
  const cancelacion = useMutation(cancelarAtencionMutation(queryClient))
  const noListo = useMutation(marcarPacienteNoListoMutation(queryClient))
  const unidadNoCorresponde = useMutation(unidadNoCorrespondeMutation(queryClient))

  // Firebase trae el incidente al día mientras está abierto, pero lo retira al cerrarse: entre la entrega y la
  // liberación ya no está ahí. Mientras tanto se usan los datos que llegaron con la atención.
  const enVivo = incidentes.find((abierto) => abierto.id === atencion.incidenteId)
  const incidente = enVivo ?? incidenteDeLaAtencion(atencion)
  const direccionIncidente = useQuery({
    ...direccionIncidenteQuery(incidente ?? { id: atencion.incidenteId ?? 0, latitud: 0, longitud: 0 }),
    enabled: incidente !== undefined,
  }).data
  // En un traslado no hay incidente: se va al origen hasta subir al paciente y al destino desde ahí. Un destino que es
  // un centro de salud ya tiene nombre, así que no hace falta buscarle la dirección.
  const punto = puntoDelTraslado(atencion)
  const conNombre = punto?.tipo === 'destino' && atencion.traslado?.centroSaludDestino != null
  const direccionDelPunto = useQuery({
    ...direccionDelPuntoQuery(punto?.ubicacion ?? { latitud: 0, longitud: 0 }),
    enabled: punto !== null && !conNombre,
  }).data
  const haciaDonde = incidente ?? punto?.ubicacion
  const metrosAlLugar = posicion && haciaDonde ? distanciaEnMetros(posicion, haciaDonde) : null
  const distancia = metrosAlLugar === null ? null : formatearDistancia(metrosAlLugar)
  const delTraslado = atencion.traslado && punto ? lugarDelTraslado(atencion.traslado, punto.tipo, direccionDelPunto) : null
  const lugar = punto
    ? tituloDelLugar(delTraslado?.nombre, distancia, punto.tipo === 'origen' ? 'Origen del traslado' : 'Destino del traslado')
    : tituloDelLugar(direccionIncidente, distancia)
  const avisoDeDistancia =
    metrosAlLugar !== null && metrosAlLugar > METROS_PARA_AVISAR_LA_DISTANCIA
      ? textoDeDistancia(metrosAlLugar, punto ? punto.tipo : 'lugar')
      : null

  const mapa = useRef<MapView>(null)
  const [regionInicial] = useState(() => {
    const inicio = incidente ?? punto?.ubicacion ?? leerPosicionActual()
    return regionAlrededorDe(inicio ?? CENTRO_POR_DEFECTO, inicio ? DELTA_BARRIO : DELTA_CIUDAD)
  })

  // Al subir al paciente el marcador pasa del origen al destino, que puede quedar fuera de la vista: se lleva la
  // cámara hasta allá.
  const tipoDePunto = punto?.tipo
  const ubicacionDelPunto = punto?.ubicacion
  const tipoMostrado = useRef(tipoDePunto)
  useEffect(() => {
    if (!ubicacionDelPunto || tipoDePunto === tipoMostrado.current) {
      return
    }
    tipoMostrado.current = tipoDePunto
    mapa.current?.animateToRegion(regionAlrededorDe(ubicacionDelPunto, DELTA_BARRIO), 600)
  }, [tipoDePunto, ubicacionDelPunto])

  function avisarError(titulo: string, error: unknown) {
    if (!(error instanceof ErrorApi && error.status === 409)) {
      toast.show(titulo, { message: mensajeDeError(error) })
      return
    }
    // La atención cambió en otro lado (transición inválida o ya finalizada): se vuelve a consultar. Si ya no es de la
    // unidad, su aviso dice qué pasó y el error de la acción sobra.
    void reconsultarTrasConflicto(queryClient, paramedicoId, atencion).then((retirado) => {
      if (!retirado) {
        toast.show(titulo, { message: mensajeDeError(error) })
      }
    })
  }

  /** Si la petición falla, se vuelve a lanzar para que el control se desbloquee y pueda reintentarse. */
  function alFallar(titulo: string) {
    return (error: unknown) => {
      avisarError(titulo, error)
      throw error
    }
  }

  function marcarLlegada() {
    const ubicacion = leerPosicionActual()
    if (!ubicacion) {
      return
    }
    return llegada
      .mutateAsync({ paramedicoId, atencionId: atencion.id, ubicacion })
      .catch(alFallar('No se pudo marcar la llegada'))
  }

  /** PB-05 CA-02: la recogida solo necesita la ubicación. Los datos del paciente son opcionales y van aparte (R3). */
  function marcarRecogida() {
    const ubicacion = leerPosicionActual()
    if (!ubicacion) {
      return
    }
    return recogida
      .mutateAsync({ paramedicoId, atencionId: atencion.id, datos: ubicacion })
      .catch(alFallar('No se pudo marcar la recogida'))
  }

  function marcarLlegadaAlHospital() {
    const ubicacion = leerPosicionActual()
    if (!ubicacion) {
      return
    }
    return llegadaAlHospital
      .mutateAsync({ paramedicoId, atencionId: atencion.id, ubicacion })
      .catch(alFallar('No se pudo marcar la llegada al destino'))
  }

  /** La unidad recien queda libre aca, no al entregar: hasta entonces sigue ocupada en el hospital. */
  function liberar() {
    return liberacion
      .mutateAsync({ paramedicoId, atencionId: atencion.id })
      .then((liberada) => {
        if (liberada === null) {
          toast.show(AVISO_YA_LIBERADA.titulo, { message: AVISO_YA_LIBERADA.mensaje })
        }
      })
      .catch(alFallar('No se pudo liberar la unidad'))
  }

  /**
   * Deja la marca con su hora y el servidor arranca la espera. Hasta que se cumple, la unidad no se puede retirar
   * por eso; subir al paciente se puede siempre.
   */
  function avisarPacienteNoListo() {
    noListo.mutate(
      { paramedicoId, atencionId: atencion.id },
      { onError: (error) => avisarError('No se pudo avisar', error) },
    )
  }

  /** Cada vez que se abre, sin el aviso de la vez anterior. */
  function abrirUnidadNoCorresponde() {
    unidadNoCorresponde.reset()
    setCorrigiendoUnidad(true)
  }

  function devolverPorUnidad(datos: { movilidad: Movilidad; oxigeno: boolean; equipo: boolean }) {
    const ubicacion = leerPosicionActual()
    if (!ubicacion) {
      return
    }
    unidadNoCorresponde.mutate(
      { paramedicoId, atencionId: atencion.id, ...ubicacion, ...datos },
      {
        onSuccess: () => setCorrigiendoUnidad(false),
        onError: (error) => {
          // Con lo marcado esta misma unidad alcanza: el diálogo queda abierto y lo dice, para corregir o subirlo.
          if (esUnidadQueAlcanza(error)) {
            return
          }
          setCorrigiendoUnidad(false)
          avisarError('No se pudo devolver el traslado', error)
        },
      },
    )
  }

  function abrirCierreSinTraslado(motivo: MotivoSinTraslado | null) {
    setMotivoSugerido(motivo)
    setCerrandoSinTraslado(true)
  }

  function cerrarSinTraslado(motivo: MotivoSinTraslado) {
    const ubicacion = leerPosicionActual()
    if (!ubicacion) {
      return
    }
    sinTraslado.mutate(
      { paramedicoId, atencionId: atencion.id, datos: { ...ubicacion, motivo } },
      {
        onSuccess: () => setCerrandoSinTraslado(false),
        onError: (error) => {
          setCerrandoSinTraslado(false)
          avisarError('No se pudo terminar la atencion', error)
        },
      },
    )
  }

  function cancelar(motivo: MotivoCancelacionPropio) {
    cancelacion.mutate(
      { paramedicoId, atencionId: atencion.id, motivo },
      {
        onSuccess: () => {
          setCancelando(false)
          toast.show('Atención cancelada', { message: MENSAJES_CANCELACION[motivo] })
        },
        onError: (error) => {
          setCancelando(false)
          avisarError('No se pudo cancelar la atención', error)
        },
      },
    )
  }

  /** La tripulación no puede hacer el traslado que le asignaron: vuelve a la cola y se le busca otra unidad. */
  function devolver() {
    cancelacion.mutate(
      { paramedicoId, atencionId: atencion.id, motivo: 'RECHAZADA_POR_PARAMEDICO' },
      {
        onSuccess: () => {
          setDevolviendo(false)
          toast.show('Traslado devuelto', { message: MENSAJES_CANCELACION.RECHAZADA_POR_PARAMEDICO })
        },
        onError: (error) => {
          setDevolviendo(false)
          avisarError('No se pudo devolver el traslado', error)
        },
      },
    )
  }

  const sinPosicion = posicion === null
  // Entregada o terminada sin traslado ya no hay nada que cancelar (ME-1): solo queda liberar la unidad.
  const sePuedeCancelar = atencion.estado !== 'PACIENTE_ENTREGADO' && atencion.estado !== 'SIN_TRASLADO'
  const conPaciente = [atencion.nombrePaciente, atencion.documentoPaciente].filter(Boolean).join(' · ')
  // En un traslado se sabe quién viaja desde antes de salir: no hay paciente que anotar.
  const seAnotaPaciente = atencion.traslado === null
  // Un traslado no tiene resumen: lo que se sabe de él ya está en su panel.
  const incidenteConResumen = atencion.traslado || atencion.incidenteId === null ? null : atencion.incidenteId
  // El push de un resumen nuevo de este incidente no suena con la atención a la vista: el resumen ya se ve acá.
  useMarcarAtencionEnPantalla(incidenteConResumen)
  // En camino nadie lee una pantalla: el resumen se lee en voz, como lo pasaría la central por radio.
  const repetirLectura = useLectura({
    incidenteId: incidenteConResumen,
    placa: atencion.placa,
    enCamino: atencion.estado === 'EN_CAMINO',
  })
  // En una emergencia el destino se elige al entregar: camino a él se muestran los centros de salud del catálogo.
  const conPacienteABordo = atencion.estado === 'PACIENTE_RECOGIDO' && atencion.traslado === null
  const centros = useQuery({ ...centrosSaludQuery(), enabled: conPacienteABordo }).data
  const centrosCercanos = centros ?? []
  const metrosAlCentro =
    posicion && centrosCercanos.length > 0
      ? Math.min(...centrosCercanos.map((centro) => distanciaEnMetros(posicion, centro)))
      : null
  const distanciaAlCentro = metrosAlCentro === null ? null : formatearDistancia(metrosAlCentro)
  const centroMasCercano =
    posicion && centrosCercanos.length > 0
      ? centrosCercanos.reduce((cerca, centro) =>
          distanciaEnMetros(posicion, centro) < distanciaEnMetros(posicion, cerca) ? centro : cerca,
        )
      : null
  // Adónde lleva el botón de navegar: al lugar o al punto del traslado; con el paciente a bordo, al centro más cercano.
  const destinoDeNavegacion =
    atencion.estado === 'EN_CAMINO' || (atencion.traslado && atencion.estado === 'PACIENTE_RECOGIDO')
      ? (haciaDonde ?? null)
      : atencion.estado === 'PACIENTE_RECOGIDO'
        ? centroMasCercano
        : null

  /**
   * El mapa vuelve a aparecer con el paciente a bordo y conserva la vista del lugar: se encuadra la unidad con los tres
   * centros más cercanos para que se vean sin buscarlos. Se llama al estar listo el mapa y al llegar el catálogo.
   */
  function encuadrarCentros() {
    if (!conPacienteABordo || !centros || centros.length === 0) {
      return
    }
    const desde = leerPosicionActual()
    const elegidos = desde
      ? [...centros].sort((a, b) => distanciaEnMetros(desde, a) - distanciaEnMetros(desde, b)).slice(0, 3)
      : centros
    const puntos = desde ? [...elegidos, desde] : elegidos
    mapa.current?.fitToCoordinates(
      puntos.map((punto) => ({ latitude: punto.latitud, longitude: punto.longitud })),
      { edgePadding: { top: 60, right: 60, bottom: 60, left: 60 }, animated: true },
    )
  }
  const alCambiarCentros = useEffectEvent(encuadrarCentros)
  useEffect(() => alCambiarCentros(), [centros, conPacienteABordo])

  const esperandoEnElLugar = atencion.estado === 'EN_EL_LUGAR'
  const terminada = atencion.estado === 'PACIENTE_ENTREGADO' || atencion.estado === 'SIN_TRASLADO'
  // El mapa importa mientras se maneja: al lugar, y con el paciente a bordo, al destino. En el lugar y al cerrar, no.
  const conMapa = !esperandoEnElLugar && !terminada

  const avisoCancelaron =
    atencion.emisoresCancelaron && !terminada ? (
      // Retirar el pedido no corta el viaje: la decisión de seguir o volverse es de la unidad.
      <XStack gap={10} px={14} py={12} rounded={14} borderWidth={1} borderColor="$enAtencion" bg="$enAtencionTinte">
        <Feather name="alert-triangle" size={20} color={tema.enAtencionTexto?.val} />
        <YStack flex={1} gap={2}>
          <Text color="$enAtencionTexto" fontSize={15} lineHeight={21} fontWeight="600">
            Quien avisó dice que ya no necesita la ambulancia
          </Text>
          <Paragraph color="$texto" fontSize={14} lineHeight={20}>
            Tú decides si sigues o te vuelves.
          </Paragraph>
        </YStack>
      </XStack>
    ) : null

  const loQueSeSabe =
    incidenteConResumen === null ? null : (
      <YStack rounded={14} bg="$fondo" overflow="hidden">
        <ScrollView
          style={{ maxHeight: altoPantalla * (conMapa ? FRACCION_LO_QUE_SE_SABE : 0.45) }}
          contentContainerStyle={{ padding: 14 }}
        >
          <TarjetaLoQueSeSabe incidenteId={incidenteConResumen} reportado={incidente?.descripciones} onRepetir={repetirLectura} />
        </ScrollView>
      </YStack>
    )

  const filaLoQueSeSabe =
    incidenteConResumen === null ? null : (
      <FilaLoQueSeSabe
        incidenteId={incidenteConResumen}
        reportado={incidente?.descripciones}
        onPress={() => router.push('/atencion/detalle' as Href)}
      />
    )

  const tareaPaciente = (pendiente: boolean) =>
    seAnotaPaciente ? (
      <Tarea
        texto={conPaciente || (pendiente ? 'Falta anotar al paciente' : 'Datos del paciente · opcional')}
        destacada={pendiente && !conPaciente}
        accion={conPaciente ? 'Editar' : 'Agregar'}
        onPress={() => router.push('/atencion/paciente')}
      />
    ) : null

  const verTodo = (
    <Button
      height={48}
      rounded={12}
      bg="$fondo"
      borderWidth={0}
      iconAfter={<Feather name="chevron-right" size={18} color={tema.texto?.val} />}
      onPress={() => router.push('/atencion/detalle' as Href)}
    >
      <Button.Text color="$texto" fontSize={15} fontWeight="600">
        {atencion.traslado ? 'Ver el traslado y sus hitos' : 'Ver todo: resumen IA y evidencias'}
      </Button.Text>
    </Button>
  )

  // El paso que toca marcar, siempre abajo y a la vista. Lo demás va encima, y si no entra, se desplaza.
  const accionPrincipal =
    atencion.estado === 'EN_CAMINO' ? (
      <YStack gap={6}>
        {avisoDeDistancia ? (
          <Paragraph color="$textoSecundario" fontSize={14} lineHeight={20} text="center">
            {avisoDeDistancia}
          </Paragraph>
        ) : null}
        <MantenerPresionado
          texto={atencion.traslado ? 'Mantén presionado: llegué al origen' : 'Mantén presionado: llegué'}
          icono="map-pin"
          apagado={sinPosicion}
          textoApagado="Esperando tu ubicación para poder marcar la llegada"
          onCompletar={marcarLlegada}
        />
      </YStack>
    ) : esperandoEnElLugar ? (
      <MantenerPresionado
        texto="Mantén presionado: paciente a bordo"
        icono="truck"
        apagado={sinPosicion}
        textoApagado="Esperando tu ubicación para poder marcar la recogida"
        onCompletar={marcarRecogida}
      />
    ) : atencion.estado === 'PACIENTE_RECOGIDO' ? (
      <MantenerPresionado
        texto="Mantén presionado: llegué al destino"
        icono="plus-square"
        apagado={sinPosicion}
        textoApagado="Esperando tu ubicación para poder marcar la llegada"
        onCompletar={marcarLlegadaAlHospital}
      />
    ) : atencion.estado === 'EN_HOSPITAL' ? (
      <BotonPrincipal onPress={() => router.push('/atencion/entrega')}>
        <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
          Entregar al paciente
        </Button.Text>
      </BotonPrincipal>
    ) : (
      // El caso terminó, pero la unidad sigue tomada hasta que se libera: entregar no es quedar libre.
      <MantenerPresionado texto="Mantén presionado: ya estoy disponible" icono="check" tono="verde" onCompletar={liberar} />
    )

  const enlacesDelLugar = esperandoEnElLugar ? (
    <YStack>
      {atencion.traslado ? (
        <>
          {/* Avisado que no estaba listo, el botón deja lugar a la espera en curso, que dice hasta cuándo. */}
          {atencion.horaAvisoNoListo === null ? (
            <Button chromeless height={48} disabled={noListo.isPending} onPress={() => avisarPacienteNoListo()}>
              <Button.Text color="$textoSecundario" fontSize={15} fontWeight="500">
                El paciente no está listo
              </Button.Text>
            </Button>
          ) : null}
          <Button chromeless height={48} onPress={abrirUnidadNoCorresponde}>
            <Button.Text color="$textoSecundario" fontSize={15} fontWeight="500">
              La unidad no corresponde
            </Button.Text>
          </Button>
        </>
      ) : null}
      {/* No trasladar es un desenlace normal, no una cancelación: va a la vista, no escondido en el menú. */}
      <Button chromeless height={48} onPress={() => abrirCierreSinTraslado(null)}>
        <Button.Text color="$textoSecundario" fontSize={15} fontWeight="600" textDecorationLine="underline">
          Terminar sin trasladar
        </Button.Text>
      </Button>
    </YStack>
  ) : null

  return (
    <YStack flex={1} bg="$fondo">
      <YStack pt={margenes.top} bg="#18181B">
        <TarjetaDeAtencion
          atencion={atencion}
          lugar={lugar}
          referencia={delTraslado?.referencia ?? null}
          distancia={distancia}
          unidadesAcudiendo={enVivo?.unidadesAcudiendo ?? 1}
          distanciaAlCentro={distanciaAlCentro}
          prioridad={enVivo?.prioridad}
          acciones={
            // Cancelar es lo único que trae el menú: si no se puede cancelar, no hay menú que abrir.
            sePuedeCancelar ? (
              <Button
                width={48}
                height={48}
                p={0}
                rounded={12}
                bg="#27272A"
                borderColor="#3F3F46"
                aria-label="Más opciones"
                onPress={() => setMenuAbierto(true)}
              >
                <Feather name="more-vertical" size={20} color="#FFFFFF" />
              </Button>
            ) : null
          }
        />
      </YStack>

      {conMapa ? (
        // Con mucho que mostrar abajo el mapa no se achica a una franja: siempre queda al menos un tercio de pantalla.
        <YStack flex={1} minH={altoPantalla * 0.25}>
          <MapView
            ref={mapa}
            style={StyleSheet.absoluteFill}
            initialRegion={regionInicial}
            onMapReady={encuadrarCentros}
            showsUserLocation={!unidadAMano}
            showsMyLocationButton={false}
            toolbarEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            userInterfaceStyle={esquema}
          >
            {unidadAMano && posicion ? <MiUnidadEnDemostracion posicion={posicion} /> : null}
            {incidente && atencion.estado === 'EN_CAMINO' ? <MarcadorIncidente incidente={incidente} destacado /> : null}
            {punto ? <MarcadorDeTraslado key={punto.tipo} punto={punto} /> : null}
            {centrosCercanos.map((centro) => (
              // P7: una "H" roja con el nombre y a cuánto queda, para elegir sin abrir nada.
              <Marker
                key={centro.id}
                coordinate={{ latitude: centro.latitud, longitude: centro.longitud }}
                anchor={{ x: 0.1, y: 0.5 }}
                title={centro.nombre}
                description={centro.direccion ?? undefined}
              >
                <XStack items="center" gap={6}>
                  <YStack width={32} height={32} rounded={8} bg="$primario" borderWidth={2} borderColor="#FFFFFF" items="center" justify="center">
                    <Text color="#FFFFFF" fontSize={15} fontWeight="600">
                      H
                    </Text>
                  </YStack>
                  <Text px={8} py={3} rounded={999} bg="$superficie" color="$texto" fontSize={12} fontWeight="600" overflow="hidden">
                    {posicion
                      ? `${centro.nombre} · ${textoDistancia(formatearDistancia(distanciaEnMetros(posicion, centro)))}`
                      : centro.nombre}
                  </Text>
                </XStack>
              </Marker>
            ))}
          </MapView>
          {/* P3 y P7: volver a la unidad, y abrir la navegación del teléfono hasta adonde se va. */}
          <YStack position="absolute" r={12} b={28} gap={10}>
            {posicion ? (
              <BotonDeMapa
                etiqueta="Centrar en mi unidad"
                icono="crosshair"
                onPress={() => mapa.current?.animateToRegion(regionAlrededorDe(posicion, DELTA_BARRIO), 400)}
              />
            ) : null}
            {destinoDeNavegacion ? (
              <BotonDeMapa
                etiqueta="Abrir la navegación"
                icono="navigation"
                principal
                onPress={() => void abrirNavegacion(destinoDeNavegacion)}
              />
            ) : null}
          </YStack>
        </YStack>
      ) : null}

      {conMapa ? (
        <YStack
          gap={12}
          px={16}
          pt={10}
          pb={12}
          mt={-16}
          maxH={altoPantalla * 0.45}
          borderTopLeftRadius={22}
          borderTopRightRadius={22}
          bg="$superficie"
          shadowColor="#000000"
          shadowOpacity={0.1}
          shadowRadius={24}
          shadowOffset={{ width: 0, height: -8 }}
          elevation={12}
        >
          <YStack self="center" width={40} height={5} rounded={999} bg="$bordeFuerte" />
          {/* Lo informativo se desplaza; la acción principal queda siempre a la vista debajo. */}
          <ScrollView style={{ flexShrink: 1 }} contentContainerStyle={{ gap: 12 }}>
            {avisoCancelaron}
            {/* P3: camino al lugar, el resumen se lee entero. P7: con el paciente a bordo, en una fila que lleva a él. */}
            {atencion.estado === 'EN_CAMINO' ? loQueSeSabe : filaLoQueSeSabe}
            {atencion.traslado ? <PanelDeTraslado traslado={atencion.traslado} /> : null}
            {atencion.estado === 'EN_CAMINO' ? null : tareaPaciente(true)}
            {atencion.estado === 'EN_CAMINO' || incidenteConResumen === null ? verTodo : null}
          </ScrollView>
          {atencion.estado === 'EN_CAMINO' ? null : <BarraDeHitos atencion={atencion} />}
          {accionPrincipal}
          {/* Devolver no es cancelar: la central asignó el traslado y la tripulación dice que no puede hacerlo. Va a
              la vista, como terminar sin trasladar, y solo mientras la unidad no llegó al origen. */}
          {atencion.traslado && atencion.estado === 'EN_CAMINO' ? (
            <Button chromeless height={44} onPress={() => setDevolviendo(true)}>
              <Button.Text color="$textoSecundario" fontSize={15} fontWeight="500" textDecorationLine="underline">
                Devolver el traslado
              </Button.Text>
            </Button>
          ) : null}
        </YStack>
      ) : (
        <>
          {/* P6: los hitos en una franja fija bajo el encabezado, a todo lo ancho. */}
          <YStack px={12} py={14} bg="$superficie" borderBottomWidth={1} borderColor="$borde">
            <HitosEnLinea atencion={atencion} />
          </YStack>
          <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 14, padding: 16 }} keyboardShouldPersistTaps="handled">
              {avisoCancelaron}
              {terminada ? (
                <YStack gap={6} p={16} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
                  <Text color="$texto" fontSize={18} fontWeight="600">
                    {atencion.estado === 'PACIENTE_ENTREGADO' ? 'Paciente entregado' : 'Atención terminada'}
                  </Text>
                  <Paragraph color="$textoSecundario" fontSize={15} lineHeight={22}>
                    Tu unidad sigue ocupada. Libérala cuando estés listo para otra emergencia.
                  </Paragraph>
                </YStack>
              ) : null}
              {terminada ? null : filaLoQueSeSabe}
              {atencion.traslado ? <PanelDeTraslado traslado={atencion.traslado} /> : null}
              {atencion.traslado && atencion.esperaHasta && esperandoEnElLugar ? (
                <EsperaDelPaciente
                  esperaHasta={atencion.esperaHasta}
                  onRetirarse={() => abrirCierreSinTraslado('PACIENTE_NO_LISTO')}
                />
              ) : null}
              {/* P6: el paciente se anota ahí mismo, sin salir de la atención. */}
              {esperandoEnElLugar && seAnotaPaciente ? (
                <TarjetaPaciente paramedicoId={paramedicoId} atencion={atencion} />
              ) : null}
              {incidenteConResumen === null ? verTodo : null}
              {enlacesDelLugar}
            </ScrollView>
            <YStack px={16} pt={12} pb={16} borderTopWidth={1} borderColor="$borde" bg="$superficie">
              {accionPrincipal}
            </YStack>
          </KeyboardAvoidingView>
        </>
      )}

      <MenuAtencion
        abierto={menuAbierto}
        esTraslado={atencion.traslado !== null}
        onCancelarAtencion={() => {
          setMenuAbierto(false)
          setCancelando(true)
        }}
        onCerrar={() => setMenuAbierto(false)}
      />
      <DialogoSinTraslado
        abierto={cerrandoSinTraslado}
        esTraslado={atencion.traslado !== null}
        esperaHasta={atencion.esperaHasta}
        motivoInicial={motivoSugerido}
        enviando={sinTraslado.isPending}
        sinPosicion={sinPosicion}
        onConfirmar={cerrarSinTraslado}
        onCerrar={() => setCerrandoSinTraslado(false)}
      />
      {atencion.traslado ? (
        <DialogoUnidadNoCorresponde
          abierto={corrigiendoUnidad}
          ficha={atencion.traslado}
          aviso={esUnidadQueAlcanza(unidadNoCorresponde.error) ? mensajeDeError(unidadNoCorresponde.error) : null}
          enviando={unidadNoCorresponde.isPending}
          sinPosicion={sinPosicion}
          onConfirmar={devolverPorUnidad}
          onCerrar={() => setCorrigiendoUnidad(false)}
        />
      ) : null}
      <DialogoCancelar
        abierto={cancelando}
        estado={atencion.estado}
        esTraslado={atencion.traslado !== null}
        enviando={cancelacion.isPending}
        onConfirmar={cancelar}
        onCerrar={() => setCancelando(false)}
      />
      <DialogoDevolverTraslado
        abierto={devolviendo}
        enviando={cancelacion.isPending}
        onConfirmar={devolver}
        onCerrar={() => setDevolviendo(false)}
      />
    </YStack>
  )
}

/** El 409 de "la unidad no corresponde" cuando, con lo que se marcó, esta misma unidad alcanza para llevarlo. */
function esUnidadQueAlcanza(error: unknown) {
  return error instanceof ErrorApi && error.codigo === 'UNIDAD_ALCANZA'
}

/**
 * "Estás a 3,2 km del lugar", o "del origen" en un traslado: lo que falta para llegar, dicho igual que en el resto de
 * la pantalla.
 */
function textoDeDistancia(metros: number, adonde: 'lugar' | 'origen' | 'destino') {
  const { valor, unidad } = formatearDistancia(metros)
  return `Estás a ${valor} ${unidad} del ${adonde}`
}

/**
 * Fila discreta con algo pendiente y opcional, sin robarle sitio al paso siguiente. El botón ocupa todo el alto de la
 * fila: 48 px para tocarlo con guantes sin que la fila crezca.
 */
function Tarea({
  texto,
  accion,
  destacada = false,
  onPress,
}: {
  texto: string
  accion: string
  destacada?: boolean
  onPress: () => void
}) {
  const tema = useTheme()
  // P7: el paciente en una fila con su ícono; tocarla abre sus datos para anotarlos o corregirlos.
  return (
    <XStack
      role="button"
      aria-label={`${texto}. ${accion}`}
      items="center"
      gap={12}
      p={12}
      rounded={14}
      bg="$fondo"
      borderWidth={1}
      borderColor={destacada ? '$enAtencion' : '$borde'}
      pressStyle={{ opacity: 0.8 }}
      onPress={onPress}
    >
      <YStack width={40} height={40} rounded={999} bg="$superficie" borderWidth={1} borderColor="$borde" items="center" justify="center">
        <Feather name="user" size={20} color={tema.textoSecundario?.val} />
      </YStack>
      <YStack flex={1} minW={0}>
        <Text color="$texto" fontSize={16} fontWeight="600" numberOfLines={1}>
          {texto}
        </Text>
        <Text color={destacada ? '$enAtencionTexto' : '$textoSecundario'} fontSize={13}>
          {accion === 'Editar' ? 'Toca para corregir sus datos' : 'Toca para anotar nombre y carnet'}
        </Text>
      </YStack>
      <Feather name="chevron-right" size={20} color={tema.textoTenue?.val} />
    </XStack>
  )
}

function textoDistancia(distancia: Distancia) {
  return `${distancia.valor} ${distancia.unidad}`
}

/** Google Maps abre la app si está instalada y si no el navegador, en Android y en iOS. */
function abrirNavegacion({ latitud, longitud }: Coordenadas) {
  return Linking.openURL(
    `https://www.google.com/maps/dir/?api=1&destination=${latitud},${longitud}&travelmode=driving`,
  )
}

type PropsBotonDeMapa = {
  etiqueta: string
  icono: 'crosshair' | 'navigation'
  /** Azul y lleno: la acción que saca de la app. */
  principal?: boolean
  onPress: () => void
}

function BotonDeMapa({ etiqueta, icono, principal = false, onPress }: PropsBotonDeMapa) {
  const tema = useTheme()
  return (
    <YStack
      role="button"
      aria-label={etiqueta}
      width={52}
      height={52}
      rounded={14}
      borderWidth={principal ? 0 : 1}
      borderColor="$borde"
      bg={principal ? '#2563EB' : '$superficie'}
      items="center"
      justify="center"
      pressStyle={{ opacity: 0.8 }}
      onPress={onPress}
    >
      <Feather name={icono} size={22} color={principal ? '#FFFFFF' : tema.texto?.val} />
    </YStack>
  )
}
