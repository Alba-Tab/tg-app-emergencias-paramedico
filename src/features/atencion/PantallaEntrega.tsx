import Feather from '@expo/vector-icons/Feather'
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { KeyboardAvoidingView, ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import {
  Button,
  H1,
  Label,
  Paragraph,
  RadioGroup,
  Spinner,
  Text,
  TextArea,
  XStack,
  YStack,
  useTheme,
  useToastController,
} from 'tamagui'

import { leerPosicionActual, usePosicionActual } from '@/features/posicion/posicionActual'
import { paramedicoGuardadoQuery } from '@/features/servicio/queries'
import { ErrorApi, mensajeDeError } from '@/shared/api/cliente'
import { distanciaEnMetros, formatearDistancia } from '@/shared/formato/distancia'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'
import { MantenerPresionado } from '@/shared/ui/MantenerPresionado'
import { PantallaDeEstado } from '@/shared/ui/PantallaDeEstado'

import type { Atencion } from './api'
import { atencionActivaQuery, centrosSaludQuery, entregarMutation, reconsultarTrasConflicto } from './queries'

const OTRO_DESTINO = 'otro'
const LARGO_MAXIMO_DESCRIPCION = 2000

function volver() {
  if (router.canGoBack()) {
    router.back()
  } else {
    router.replace('/')
  }
}

/**
 * PB-05 R4, CA-09 y CA-10: la entrega registra siempre la ubicación actual. El centro de salud es una referencia
 * opcional y la descripción cubre destinos no catalogados: la entrega nunca se bloquea por el catálogo.
 */
export function PantallaEntrega() {
  const paramedico = useQuery(paramedicoGuardadoQuery()).data
  const atencion = useQuery({ ...atencionActivaQuery(paramedico?.id ?? 0), enabled: paramedico != null })

  if (atencion.isPending) {
    return <PantallaDeEstado cargando />
  }

  if (!paramedico || !atencion.data || atencion.data.estado !== 'EN_HOSPITAL') {
    return (
      <PantallaDeEstado
        titulo="No hay un paciente por entregar"
        descripcion="La entrega se marca después de llegar al destino."
      >
        <BotonPrincipal onPress={volver}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Volver
          </Button.Text>
        </BotonPrincipal>
      </PantallaDeEstado>
    )
  }

  return <FormularioEntrega paramedicoId={paramedico.id} atencion={atencion.data} />
}

/** Arranca de la atención ya cargada: en un traslado, el destino viene elegido desde que se pidió. */
function FormularioEntrega({ paramedicoId, atencion }: { paramedicoId: number; atencion: Atencion }) {
  const margenes = useSafeAreaInsets()
  const tema = useTheme()
  const queryClient = useQueryClient()
  const toast = useToastController()
  const centros = useQuery(centrosSaludQuery())
  const entregar = useMutation(entregarMutation(queryClient))
  const posicion = usePosicionActual()
  const sinPosicion = posicion === null
  const traslado = atencion.traslado
  const centroDelTraslado = traslado?.centroSaludDestinoId ?? null

  // Se puede cambiar si lo terminan dejando en otro lado. Sin centro, lo que se sabe del destino es el detalle que dejó
  // quien pidió el traslado.
  const [destino, setDestino] = useState(() =>
    centroDelTraslado !== null ? String(centroDelTraslado) : traslado?.destinoDetalle ? OTRO_DESTINO : '',
  )
  const [descripcion, setDescripcion] = useState(() =>
    centroDelTraslado === null ? (traslado?.destinoDetalle ?? '') : '',
  )

  const atencionId = atencion.id

  // El centro del traslado se ve elegido aunque el catálogo todavía no haya llegado, o no lo traiga.
  const faltaEnElCatalogo = centroDelTraslado !== null && !centros.data?.some((centro) => centro.id === centroDelTraslado)
  // Con la posición, los centros van del más cercano al más lejano y cada uno dice a cuánto queda.
  const porCercania = (centros.data ?? [])
    .map((centro) => ({ centro, metros: posicion ? distanciaEnMetros(posicion, centro) : null }))
    .sort((a, b) => (a.metros ?? 0) - (b.metros ?? 0))
  const opciones = [
    ...(faltaEnElCatalogo
      ? [{ valor: String(centroDelTraslado), titulo: traslado?.centroSaludDestino ?? 'Destino del traslado', detalle: null }]
      : []),
    ...porCercania.map(({ centro, metros }, indice) => ({
      valor: String(centro.id),
      titulo: centro.nombre,
      detalle:
        metros === null
          ? centro.direccion
          : `A ${formatearDistancia(metros).valor} ${formatearDistancia(metros).unidad} de ti${indice === 0 ? ' · el más cercano' : ''}`,
    })),
    { valor: OTRO_DESTINO, titulo: 'Otro destino', detalle: 'Ej.: casa del paciente' },
  ]
  const esOtro = destino === OTRO_DESTINO

  /** Como en la atención: tras un 409 se vuelve a consultar, y si ya no es de la unidad lo dice su aviso. */
  function avisarError(error: unknown) {
    const mostrar = () => toast.show('No se pudo marcar la entrega', { message: mensajeDeError(error) })
    if (!(error instanceof ErrorApi && error.status === 409)) {
      mostrar()
      return
    }
    void reconsultarTrasConflicto(queryClient, paramedicoId, atencion).then((retirado) => {
      if (!retirado) {
        mostrar()
      }
    })
  }

  function marcarEntrega() {
    const ubicacion = leerPosicionActual()
    if (!ubicacion) {
      return
    }
    // La descripción es la del otro destino: con un centro elegido no viaja.
    const texto = esOtro ? descripcion.trim() : ''
    return entregar
      .mutateAsync({
        paramedicoId,
        atencionId,
        datos: {
          ...ubicacion,
          centroSaludId: destino && destino !== OTRO_DESTINO ? Number(destino) : undefined,
          destinoDescripcion: texto.length > 0 ? texto : undefined,
        },
      })
      .then((entregada) => {
        // Los tiempos del servicio vienen en la respuesta: el cierre los muestra sin volver a consultar.
        router.replace({
          pathname: '/atencion/cierre',
          params: {
            llegada: entregada.horaLlegada ?? '',
            recogida: entregada.horaRecogida ?? '',
            hospital: entregada.horaLlegadaHospital ?? '',
            entrega: entregada.horaEntrega ?? '',
          },
        })
      })
      .catch((error: unknown) => {
        avisarError(error)
        // Se vuelve a lanzar para que el control se desbloquee y pueda reintentarse.
        throw error
      })
  }

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <YStack flex={1} bg="$fondo" pt={margenes.top + 8} pb={margenes.bottom + 20}>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 20, gap: 22 }} keyboardShouldPersistTaps="handled">
          <XStack items="center" gap={12}>
            <Button
              width={48}
              height={48}
              p={0}
              rounded={999}
              bg="$superficie"
              borderColor="$borde"
              aria-label="Volver a la atención"
              onPress={volver}
            >
              <Feather name="chevron-left" size={24} color={tema.texto?.val} />
            </Button>
            <H1 color="$texto" fontSize={24} lineHeight={30} fontWeight="600">
              ¿Dónde lo entregas?
            </H1>
          </XStack>

          <YStack gap={10}>
            <Text color="$textoTenue" fontSize={12} fontWeight="600" letterSpacing={0.5}>
              DESTINO
            </Text>

            {centros.isPending ? (
              <XStack items="center" gap={10} py={12}>
                <Spinner color="$primario" />
                <Paragraph color="$textoSecundario" fontSize={14}>
                  Cargando centros de salud…
                </Paragraph>
              </XStack>
            ) : null}
            {centros.isError ? (
              <Paragraph color="$textoSecundario" fontSize={14} lineHeight={20}>
                No pudimos cargar los centros de salud. Puedes entregar igual describiendo el destino.
              </Paragraph>
            ) : null}

            <RadioGroup value={destino} onValueChange={setDestino} gap={10} aria-label="Destino de la entrega">
              {opciones.map((opcion) => {
                const elegido = destino === opcion.valor
                const id = `destino-${opcion.valor}`
                return (
                  <XStack
                    key={opcion.valor}
                    items="center"
                    gap={12}
                    p={14}
                    rounded={14}
                    borderWidth={elegido ? 2 : 1}
                    borderColor={elegido ? '$primario' : '$borde'}
                    bg={elegido ? '$primarioTinte' : '$superficie'}
                    onPress={() => setDestino(opcion.valor)}
                  >
                    <RadioGroup.Item value={opcion.valor} id={id} size="$4" borderColor={elegido ? '$primario' : '$bordeFuerte'}>
                      <RadioGroup.Indicator bg="$primario" />
                    </RadioGroup.Item>
                    <YStack flex={1} gap={2}>
                      <Label htmlFor={id} color="$texto" fontSize={15} lineHeight={20} fontWeight={elegido ? '600' : '500'}>
                        {opcion.titulo}
                      </Label>
                      {opcion.detalle ? (
                        <Text color="$textoSecundario" fontSize={13}>
                          {opcion.detalle}
                        </Text>
                      ) : null}
                    </YStack>
                    {opcion.valor === OTRO_DESTINO ? null : (
                      <MaterialCommunityIcons name="hospital-building" size={22} color={tema.primario?.val} />
                    )}
                  </XStack>
                )
              })}
            </RadioGroup>
          </YStack>

          {/* P8: la descripción va aparte y solo se escribe con "Otro destino": con un centro elegido no viaja. */}
          <YStack gap={8} opacity={esOtro ? 1 : 0.6}>
            <Label htmlFor="descripcionDestino" color="$textoSecundario" fontSize={14} lineHeight={20} fontWeight="500">
              Descripción del destino (solo con "Otro destino")
            </Label>
            <TextArea
              id="descripcionDestino"
              value={descripcion}
              onChangeText={setDescripcion}
              // Escribir aquí es elegir "Otro destino": no hace falta marcarlo antes.
              onFocus={() => setDestino(OTRO_DESTINO)}
              placeholder="Ej.: casa del paciente"
              placeholderTextColor="$textoTenue"
              maxLength={LARGO_MAXIMO_DESCRIPCION}
              minH={64}
              rounded={12}
              fontSize={15}
              bg="$superficie"
              borderColor="$borde"
            />
          </YStack>

          <XStack items="center" gap={10} p={14} rounded={12} bg="$borde">
            <Feather name="map-pin" size={16} color={tema.textoSecundario?.val} />
            <Paragraph flex={1} color="$textoSecundario" fontSize={14} lineHeight={20}>
              Tu ubicación actual queda como punto de entrega.
            </Paragraph>
          </XStack>
        </ScrollView>

        {/* Último hito irreversible del servicio: se confirma sosteniendo, igual que la llegada y la recogida. */}
        <YStack px={20} pt={12} gap={10} borderTopWidth={1} borderColor="$borde">
          <Paragraph color="$textoSecundario" fontSize={14} lineHeight={20} text="center">
            Después liberas la unidad para otra emergencia
          </Paragraph>
          <MantenerPresionado
            texto="Mantén presionado: entregado"
            icono="check"
            apagado={sinPosicion}
            textoApagado="Esperando tu ubicación para poder marcar la entrega"
            onCompletar={marcarEntrega}
          />
        </YStack>
      </YStack>
    </KeyboardAvoidingView>
  )
}
