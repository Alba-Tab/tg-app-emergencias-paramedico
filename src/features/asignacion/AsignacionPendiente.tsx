import Feather from '@expo/vector-icons/Feather'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, H2, Label, Paragraph, RadioGroup, Sheet, Spinner, Text, XStack, YStack, useTheme } from 'tamagui'

import { textoPersonasAfectadas } from '@/features/incidentes/cercania'
import { EtiquetaPrioridad } from '@/features/incidentes/EtiquetaPrioridad'
import { useIncidentesAbiertos } from '@/features/incidentes/incidentesAbiertos'
import { direccionIncidenteQuery } from '@/features/incidentes/queries'
import { usePosicionActual } from '@/features/posicion/posicionActual'
import { mensajeDeError } from '@/shared/api/cliente'
import { distanciaEnMetros, formatearDistancia } from '@/shared/formato/distancia'
import { useAhora } from '@/shared/reloj/useAhora'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'

import type { Asignacion } from './api'
import {
  asignacionPendienteQuery,
  confirmarAsignacionMutation,
  rechazarAsignacionMutation,
  tiposDeSucesoQuery,
} from './queries'

/** Por que la tripulacion no puede ir. Se manda el texto: la central lo lee tal cual. */
const MOTIVOS = ['La unidad tiene una falla', 'Estamos con otro paciente', 'No tenemos el equipo completo', 'Otro motivo']

type Props = {
  paramedicoId: number
}

/**
 * La central le asigno un incidente a esta unidad y espera su confirmacion (PB-34). Se muestra sobre el mapa hasta
 * que la tripulacion contesta, se acaba el tiempo o la asignacion deja de hacer falta. No se cierra tocando afuera:
 * hay que contestar si se va o por que no.
 */
export function AsignacionPendiente({ paramedicoId }: Props) {
  const asignacion = useQuery(asignacionPendienteQuery(paramedicoId)).data
  return asignacion ? <Aviso key={asignacion.id} paramedicoId={paramedicoId} asignacion={asignacion} /> : null
}

function Aviso({ paramedicoId, asignacion }: Props & { asignacion: Asignacion }) {
  const margenes = useSafeAreaInsets()
  const tema = useTheme()
  const queryClient = useQueryClient()
  const ahora = useAhora(1_000)
  const [eligiendoMotivo, setEligiendoMotivo] = useState(false)
  const [motivo, setMotivo] = useState<string | null>(null)
  const direccion = useQuery(
    direccionIncidenteQuery({ id: asignacion.incidenteId, latitud: asignacion.latitud, longitud: asignacion.longitud }),
  ).data
  const posicion = usePosicionActual()
  const tipos = useQuery(tiposDeSucesoQuery()).data
  const queTipo = tipos?.find((tipo) => tipo.codigo === asignacion.tipoSuceso)?.nombre ?? null
  // La de la oferta es una foto del momento en que se ofreció; la del incidente en vivo puede haber subido después.
  const { incidentes } = useIncidentesAbiertos()
  const prioridad =
    incidentes.find((incidente) => incidente.id === asignacion.incidenteId)?.prioridad ?? asignacion.prioridad
  const distancia = posicion ? formatearDistancia(distanciaEnMetros(posicion, asignacion)) : null
  const confirmar = useMutation(confirmarAsignacionMutation(queryClient))
  const rechazar = useMutation(rechazarAsignacionMutation(queryClient))
  const enviando = confirmar.isPending || rechazar.isPending
  const segundos = Math.max(0, Math.ceil((new Date(asignacion.venceEn).getTime() - ahora) / 1000))
  const error = confirmar.error ?? rechazar.error

  useEffect(() => {
    // Con el tiempo cumplido, el servidor se la pasa a otra unidad: se vuelve a preguntar para que el aviso se vaya.
    if (segundos === 0) {
      void queryClient.invalidateQueries({ queryKey: asignacionPendienteQuery(paramedicoId).queryKey })
    }
  }, [segundos, paramedicoId, queryClient])

  const total = Math.max(1, Math.ceil((new Date(asignacion.venceEn).getTime() - new Date(asignacion.ofrecidaEn).getTime()) / 1000))
  const queda = Math.min(1, segundos / total)

  return (
    <Sheet
      modal
      open
      snapPointsMode="percent"
      snapPoints={[100]}
      dismissOnSnapToBottom={false}
      dismissOnOverlayPress={false}
      disableDrag
    >
      <Sheet.Overlay bg="$velo" transition="quick" enterStyle={{ opacity: 0 }} exitStyle={{ opacity: 0 }} />
      <Sheet.Frame bg="$fondo">
        <YStack bg="$primario" px={20} pt={margenes.top + 20} pb={20} gap={14}>
          <XStack items="center" gap={16}>
            <YStack
              width={84}
              height={84}
              rounded={999}
              borderWidth={6}
              borderColor="rgba(255,255,255,0.35)"
              items="center"
              justify="center"
              aria-live="polite"
            >
              {/* Hasta tres cifras: el número grande y la "s" chica en la misma línea, sin partirse. */}
              <Text color="$primarioTexto" fontSize={segundos >= 100 ? 24 : 28} fontWeight="600" fontFamily="$mono" numberOfLines={1}>
                {segundos}
                <Text color="$primarioTexto" fontSize={14} fontWeight="600">
                  {' s'}
                </Text>
              </Text>
            </YStack>
            <YStack flex={1} gap={4}>
              <Text color="$primarioTexto" fontSize={14} fontWeight="600" opacity={0.9}>
                {segundos > 0 ? 'Nueva asignación · contesta a tiempo' : 'Se acabó el tiempo: pasa a otra unidad'}
              </Text>
              <H2 color="$primarioTexto" fontSize={25} lineHeight={30} fontWeight="600">
                {eligiendoMotivo ? '¿Por qué no pueden ir?' : 'Te asignaron una emergencia'}
              </H2>
            </YStack>
          </XStack>
          <YStack height={6} rounded={999} bg="rgba(255,255,255,0.3)" overflow="hidden" aria-hidden>
            <YStack height={6} width={`${Math.round(queda * 100)}%`} rounded={999} bg="$primarioTexto" />
          </YStack>
        </YStack>

        <YStack flex={1} gap={12} p={16}>
          {eligiendoMotivo ? (
            <>
              <Paragraph color="$textoSecundario" fontSize={15} lineHeight={22}>
                El motivo es obligatorio. La emergencia pasa en el momento a la unidad siguiente.
              </Paragraph>
              <RadioGroup value={motivo ?? ''} onValueChange={setMotivo} gap={10} aria-label="Motivo para no ir">
                {MOTIVOS.map((opcion, indice) => {
                  const elegido = motivo === opcion
                  const id = `motivo-asignacion-${indice}`
                  return (
                    <XStack
                      key={opcion}
                      items="center"
                      gap={14}
                      minH={56}
                      px={16}
                      py={12}
                      rounded={16}
                      borderWidth={elegido ? 2 : 1}
                      borderColor={elegido ? '$primario' : '$borde'}
                      bg={elegido ? '$primarioTinte' : '$superficie'}
                      onPress={() => setMotivo(opcion)}
                    >
                      <RadioGroup.Item value={opcion} id={id} size="$4" borderColor={elegido ? '$primario' : '$bordeFuerte'}>
                        <RadioGroup.Indicator bg="$primario" />
                      </RadioGroup.Item>
                      <Label flex={1} htmlFor={id} color="$texto" fontSize={16} lineHeight={21} fontWeight="600">
                        {opcion}
                      </Label>
                    </XStack>
                  )
                })}
              </RadioGroup>
            </>
          ) : (
            <>
              <YStack gap={12} p={16} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
                <XStack gap={12} items="flex-start">
                  <Feather name="map-pin" size={24} color={tema.primario?.val} style={{ marginTop: 2 }} />
                  <YStack flex={1} gap={2}>
                    <Text color="$texto" fontSize={19} lineHeight={25} fontWeight="600">
                      {direccion ?? 'Ubicación en el mapa'}
                    </Text>
                    {direccion ? (
                      <Text color="$textoSecundario" fontSize={13}>
                        Dirección aproximada del teléfono
                      </Text>
                    ) : null}
                  </YStack>
                </XStack>
                <XStack gap={8}>
                  <Dato titulo="En línea recta" valor={distancia ? `${distancia.valor} ${distancia.unidad}` : 'Sin tu ubicación'} />
                  <Dato titulo="Llegada" valor={asignacion.minutosDeLlegada != null ? `A unos ${asignacion.minutosDeLlegada} min` : 'Sin calcular'} />
                </XStack>
              </YStack>

              {/* P2: lo que se sabe del caso antes de aceptar, en su propia tarjeta. El tipo de suceso llega como código. */}
              <YStack gap={12} p={16} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
                {prioridad ? (
                  <EtiquetaPrioridad prioridad={prioridad} />
                ) : (
                  // Sin prioridad todavía: el protocolo la fija con lo que conteste el ciudadano, y llega sola.
                  <Text color="$textoSecundario" fontSize={14} lineHeight={20}>
                    Prioridad sin definir: la central la fija con lo que conteste quien pidió ayuda.
                  </Text>
                )}
                <XStack gap={8}>
                  {queTipo ? <Dato titulo="Qué pasó" valor={queTipo} /> : null}
                  <Dato titulo="Personas" valor={textoPersonasAfectadas(asignacion.cantidadAfectados ?? undefined)} />
                </XStack>
                <XStack gap={10} px={14} py={12} rounded={12} bg="$fondo">
                  <Feather name="lock" size={16} color={tema.textoSecundario?.val} style={{ marginTop: 2 }} />
                  <Paragraph flex={1} color="$textoSecundario" fontSize={14} lineHeight={20}>
                    El resumen IA y las evidencias se abren cuando aceptas.
                  </Paragraph>
                </XStack>
              </YStack>
            </>
          )}

          {error ? (
            <Paragraph color="$enAtencionTexto" fontSize={14} lineHeight={20}>
              {mensajeDeError(error)}
            </Paragraph>
          ) : null}
        </YStack>

        <YStack gap={10} px={16} pt={12} pb={margenes.bottom + 20}>
          {eligiendoMotivo ? (
            <>
              <Button
                height={56}
                rounded={14}
                borderWidth={0}
                bg="$texto"
                pressStyle={{ bg: '$textoSecundario' }}
                disabled={!motivo || enviando}
                opacity={!motivo || enviando ? 0.5 : 1}
                icon={rechazar.isPending ? <Spinner color="$fondo" /> : undefined}
                onPress={() => motivo && rechazar.mutate({ paramedicoId, motivo })}
              >
                <Button.Text color="$fondo" fontSize={17} fontWeight="600">
                  Enviar motivo
                </Button.Text>
              </Button>
              <Button chromeless height={44} disabled={enviando} onPress={() => setEligiendoMotivo(false)}>
                <Button.Text color="$textoSecundario" fontSize={15} fontWeight="600" textDecorationLine="underline">
                  Volver, sí podemos ir
                </Button.Text>
              </Button>
            </>
          ) : (
            <>
              <BotonPrincipal
                height={60}
                disabled={enviando}
                opacity={enviando ? 0.6 : 1}
                icon={
                  confirmar.isPending ? (
                    <Spinner color="$primarioTexto" />
                  ) : (
                    <Feather name="navigation" size={20} color={tema.primarioTexto?.val} />
                  )
                }
                onPress={() => confirmar.mutate({ paramedicoId })}
              >
                <Button.Text color="$primarioTexto" fontSize={19} fontWeight="600">
                  Vamos
                </Button.Text>
              </BotonPrincipal>
              <Button
                height={52}
                rounded={14}
                bg="$superficie"
                borderColor="$bordeFuerte"
                disabled={enviando}
                onPress={() => setEligiendoMotivo(true)}
              >
                <Button.Text color="$texto" fontSize={16} fontWeight="600">
                  No podemos ir
                </Button.Text>
              </Button>
            </>
          )}
        </YStack>
      </Sheet.Frame>
    </Sheet>
  )
}

function Dato({ titulo, valor }: { titulo: string; valor: string }) {
  return (
    <YStack flex={1} gap={2} px={12} py={10} rounded={12} bg="$fondo">
      <Text color="$textoSecundario" fontSize={13}>
        {titulo}
      </Text>
      <Text color="$texto" fontSize={16} lineHeight={21} fontWeight="600">
        {valor}
      </Text>
    </YStack>
  )
}
