import Feather from '@expo/vector-icons/Feather'
import { useState } from 'react'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Paragraph, Text, XStack, YStack, useTheme } from 'tamagui'

import { activarUbicacion, avisoDeUbicacion, useEstadoUbicacion } from '@/features/posicion/estadoUbicacion'

import type { Ambulancia } from './api'
import { AvisoFueraDeServicio } from './AvisoFueraDeServicio'
import { EstadoAmbulancia } from './EstadoAmbulancia'
import { HojaDeTurno } from './HojaDeTurno'

type Props = {
  ambulancia: Ambulancia
  nombreParamedico: string
  inicioTurno: string
}

/**
 * Encabezado del inicio: la unidad, quién está de turno y su estado. Tocar el estado abre el turno. Si la ubicación
 * no está llegando lo dice debajo, con el acceso para activarla; antes fallaba en silencio.
 */
export function TarjetaDeTurno({ ambulancia, nombreParamedico, inicioTurno }: Props) {
  const tema = useTheme()
  const margenes = useSafeAreaInsets()
  const [hojaAbierta, setHojaAbierta] = useState(false)
  const aviso = avisoDeUbicacion(useEstadoUbicacion())

  return (
    <YStack bg="$superficie" borderBottomWidth={1} borderColor="$borde" pt={margenes.top}>
      <XStack items="center" gap={12} pl={20} pr={16} py={12}>
        <YStack flex={1} minW={0} gap={2}>
          <Text color="$texto" fontFamily="$mono" fontSize={18} fontWeight="600">
            {ambulancia.placa}
          </Text>
          <Text color="$textoSecundario" fontSize={14} numberOfLines={1}>
            {`${nombreParamedico} · en servicio`}
          </Text>
        </YStack>
        <XStack
          role="button"
          aria-label="Tu turno"
          items="center"
          gap={2}
          minH={44}
          pressStyle={{ opacity: 0.7 }}
          onPress={() => setHojaAbierta(true)}
        >
          <EstadoAmbulancia estado={ambulancia.estado} />
          <Feather name="chevron-down" size={18} color={tema.textoTenue?.val} />
        </XStack>
      </XStack>

      {aviso ? (
        <XStack items="center" gap={12} px={16} py={10} bg="$enAtencionTinte">
          <Paragraph flex={1} color="$enAtencionTexto" fontSize={14} lineHeight={19}>
            {aviso.texto}
          </Paragraph>
          {aviso.conAccion ? (
            <Button
              size="$3"
              height={44}
              rounded={10}
              bg="$primario"
              borderWidth={0}
              pressStyle={{ bg: '$primarioPresionado' }}
              onPress={activarUbicacion}
            >
              <Button.Text color="$primarioTexto" fontSize={14} fontWeight="600">
                Activar
              </Button.Text>
            </Button>
          ) : null}
        </XStack>
      ) : null}

      {ambulancia.estado === 'FUERA_DE_SERVICIO' ? (
        <YStack px={16} pb={12}>
          <AvisoFueraDeServicio ambulanciaId={ambulancia.id} />
        </YStack>
      ) : null}

      <HojaDeTurno
        abierta={hojaAbierta}
        placa={ambulancia.placa}
        inicio={inicioTurno}
        onCerrar={() => setHojaAbierta(false)}
      />
    </YStack>
  )
}
