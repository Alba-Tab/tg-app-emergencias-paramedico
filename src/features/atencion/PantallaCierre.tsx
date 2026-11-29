import Feather from '@expo/vector-icons/Feather'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import { useEffect, useRef } from 'react'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, H1, Paragraph, Text, XStack, YStack, useTheme, useToastController } from 'tamagui'

import { paramedicoGuardadoQuery } from '@/features/servicio/queries'
import { mensajeDeError } from '@/shared/api/cliente'
import { horaCorta } from '@/shared/formato/tiempo'
import { Insignia } from '@/shared/ui/Insignia'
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
    <YStack flex={1} bg="$superficie" pt={margenes.top + 8} pb={margenes.bottom + 8}>
      <XStack px={20} items="center" justify="space-between">
        <Button
          width={48}
          height={48}
          p={0}
          rounded={999}
          bg="$superficie"
          borderColor="$borde"
          aria-label="Volver"
          onPress={volver}
        >
          <Feather name="chevron-left" size={24} color={tema.texto?.val} />
        </Button>
        <Insignia tono="ambar" conPunto>
          Unidad ocupada
        </Insignia>
      </XStack>

      {/* En un teléfono bajo el recorrido no entra entero: se desplaza en vez de quedar debajo del control. */}
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', paddingVertical: 12 }}>
        <YStack items="center" gap={12} px={24}>
          <YStack width={56} height={56} rounded={999} bg="$disponible" items="center" justify="center">
            <Feather name="check" size={28} color="#FFFFFF" />
          </YStack>

          <YStack items="center" gap={4}>
            <Text color="$textoTenue" fontSize={12} fontWeight="600" letterSpacing={0.5}>
              ATENCIÓN TERMINADA
            </Text>
            <H1 color="$texto" fontSize={26} lineHeight={32} fontWeight="600" text="center">
              Paciente entregado
            </H1>
          </YStack>

          <Paragraph color="$textoSecundario" fontSize={16} lineHeight={24} text="center">
            {atencion?.traslado
              ? 'Tu unidad sigue ocupada. Libérala cuando estés listo para volver a salir.'
              : 'Tu unidad sigue ocupada. Libérala cuando estés listo para otra emergencia.'}
          </Paragraph>

          <YStack self="stretch" gap={8} px={16} py={14} rounded={16} borderWidth={1} borderColor="$borde" bg="$fondo">
            <Text color="$texto" fontSize={15} fontWeight="600">
              Recorrido
            </Text>
            {atencion ? <Tiempo etiqueta="Tomado" hora={atencion.horaToma} /> : null}
            <Tiempo etiqueta="Llegada" hora={tiempos.llegada} />
            <Tiempo etiqueta="Paciente a bordo" hora={tiempos.recogida} />
            <Tiempo etiqueta="Llegada al destino" hora={tiempos.hospital} />
            <Tiempo etiqueta="Entrega" hora={tiempos.entrega} />
          </YStack>
        </YStack>
      </ScrollView>

      <YStack px={20} gap={6}>
        <MantenerPresionado texto="Mantén presionado: ya estoy disponible" onCompletar={liberar} />

        {/* Todavía con papeleo o limpieza: se vuelve al mapa y la unidad se libera desde ahí. */}
        <Button self="stretch" height={48} rounded={14} chromeless onPress={() => router.dismissTo('/')}>
          <Button.Text color="$texto" fontSize={15} fontWeight="500">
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
      <Text color="$texto" fontFamily="$mono" fontSize={15} fontWeight="500">
        {hora ? horaCorta(hora) : '—'}
      </Text>
    </XStack>
  )
}
