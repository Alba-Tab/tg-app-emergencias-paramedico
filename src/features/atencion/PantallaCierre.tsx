import Feather from '@expo/vector-icons/Feather'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef } from 'react'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Paragraph, Text, XStack, YStack, useTheme, useToastController } from 'tamagui'

import { paramedicoGuardadoQuery } from '@/features/servicio/queries'
import { mensajeDeError } from '@/shared/api/cliente'
import { horaCorta } from '@/shared/formato/tiempo'
import { MantenerPresionado } from '@/shared/ui/MantenerPresionado'

import { atencionActivaQuery, liberarMutation } from './queries'
import { AVISO_YA_LIBERADA } from './textos'

type Tiempos = {
  llegada: string
  recogida: string
  hospital: string
  entrega: string
}

function volver() {
  if (router.canGoBack()) {
    router.back()
  } else {
    router.replace('/')
  }
}

/**
 * PB-05 CA-03: el paciente quedó entregado. Pero la unidad todavía no está libre: entre dejarlo en el hospital y
 * poder salir a otra emergencia pasan la entrega al médico, el papeleo y la limpieza. Por eso el cierre no es
 * automático, se declara acá.
 */
export function PantallaCierre() {
  const margenes = useSafeAreaInsets()
  const tema = useTheme()
  const tiempos = useLocalSearchParams<Tiempos>()
  const queryClient = useQueryClient()
  const toast = useToastController()
  const paramedico = useQuery(paramedicoGuardadoQuery()).data
  const atencion = useQuery({ ...atencionActivaQuery(paramedico?.id ?? 0), enabled: paramedico != null }).data
  const liberacion = useMutation(liberarMutation(queryClient))

  // Si la liberó otro con esta pantalla abierta —la central, o el compañero desde su teléfono—, acá ya no queda nada
  // que hacer: se vuelve a Inicio y se dice por qué.
  const liberadaPorOtro = atencion === null && liberacion.isIdle
  const avisada = useRef(false)
  useEffect(() => {
    if (liberadaPorOtro && !avisada.current) {
      avisada.current = true
      toast.show(AVISO_YA_LIBERADA.titulo, { message: AVISO_YA_LIBERADA.mensaje })
      router.dismissTo('/')
    }
  }, [liberadaPorOtro, toast])

  function liberar() {
    // Si ya no hay atención ocupando la unidad, alguien la liberó antes: no hay nada que hacer más que volver.
    if (!paramedico || !atencion) {
      router.dismissTo('/')
      return
    }
    return liberacion
      .mutateAsync({ paramedicoId: paramedico.id, atencionId: atencion.id })
      .then((liberada) => {
        if (liberada === null) {
          toast.show(AVISO_YA_LIBERADA.titulo, { message: AVISO_YA_LIBERADA.mensaje })
        }
        router.dismissTo('/')
      })
      .catch((error: unknown) => {
        toast.show('No se pudo liberar la unidad', { message: mensajeDeError(error) })
        // Se vuelve a lanzar para que el control se desbloquee y pueda reintentarse.
        throw error
      })
  }

  return (
    <YStack flex={1} bg="$fondo">
      {/* P9: el mismo encabezado oscuro de la atención, que sigue tomada hasta liberarse. */}
      <XStack items="center" gap={12} pl={8} pr={20} pt={margenes.top + 10} pb={12} bg="#18181B">
        <Button width={44} height={44} p={0} rounded={12} chromeless aria-label="Volver" onPress={volver}>
          <Feather name="chevron-left" size={24} color="#FFFFFF" />
        </Button>
        <YStack flex={1} gap={2}>
          <XStack items="center" gap={6}>
            <XStack width={8} height={8} rounded={999} bg="#FBBF24" />
            <Text color="#FBBF24" fontSize={14} fontWeight="600">
              Unidad ocupada
            </Text>
          </XStack>
          <Text color="#FFFFFF" fontSize={20} lineHeight={25} fontWeight="600">
            Atención terminada
          </Text>
        </YStack>
      </XStack>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ gap: 14, padding: 16 }}>
        <XStack items="center" gap={14} p={16} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
          <YStack width={52} height={52} shrink={0} rounded={999} bg="$disponibleTinte" items="center" justify="center">
            <Feather name="check" size={26} color={tema.disponibleTexto?.val} />
          </YStack>
          <YStack flex={1} gap={2}>
            <Text color="$texto" fontSize={18} fontWeight="600">
              Paciente entregado
            </Text>
            <Paragraph color="$textoSecundario" fontSize={15} lineHeight={21}>
              {atencion?.traslado
                ? 'Tu unidad sigue ocupada. Libérala cuando estés listo para volver a salir.'
                : 'Tu unidad sigue ocupada. Libérala cuando estés listo para otra emergencia.'}
            </Paragraph>
          </YStack>
        </XStack>

        <YStack gap={8} p={16} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
          <Text color="$texto" fontSize={16} fontWeight="600">
            Recorrido
          </Text>
          {atencion ? <Tiempo etiqueta="Tomado" hora={atencion.horaToma} /> : null}
          <Tiempo etiqueta="Llegada" hora={tiempos.llegada} />
          <Tiempo etiqueta="Paciente a bordo" hora={tiempos.recogida} />
          <Tiempo etiqueta="Llegada al destino" hora={tiempos.hospital} />
          <Tiempo etiqueta="Entrega" hora={tiempos.entrega} />
        </YStack>
      </ScrollView>

      <YStack gap={4} px={16} pt={12} pb={margenes.bottom + 8} borderTopWidth={1} borderColor="$borde" bg="$superficie">
        <MantenerPresionado texto="Mantén presionado: ya estoy disponible" icono="check" tono="verde" onCompletar={liberar} />
        {/* Todavía con papeleo o limpieza: se vuelve al mapa y la unidad se libera desde ahí. */}
        <Button self="stretch" height={44} rounded={14} chromeless onPress={() => router.dismissTo('/')}>
          <Button.Text color="$textoSecundario" fontSize={15} fontWeight="500">
            Ahora no
          </Button.Text>
        </Button>
      </YStack>
    </YStack>
  )
}

function Tiempo({ etiqueta, hora }: { etiqueta: string; hora: string | undefined }) {
  return (
    <XStack items="center" justify="space-between" gap={12}>
      <Text color="$textoSecundario" fontSize={15}>
        {etiqueta}
      </Text>
      <Text color="$texto" fontFamily="$mono" fontSize={15} fontWeight="600">
        {hora ? horaCorta(hora) : '—'}
      </Text>
    </XStack>
  )
}
