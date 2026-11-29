import type { ReactNode } from 'react'
import Feather from '@expo/vector-icons/Feather'
import { Text, XStack, useTheme } from 'tamagui'

export type TonoInsignia = 'verde' | 'ambar' | 'gris'

const TONOS = {
  verde: { fondo: '$disponibleTinte', texto: '$disponibleTexto', punto: '$disponible' },
  ambar: { fondo: '$enAtencionTinte', texto: '$enAtencionTexto', punto: '$enAtencion' },
  gris: { fondo: '$fueraServicioTinte', texto: '$fueraServicioTexto', punto: '$fueraServicio' },
} as const

type Props = {
  tono: TonoInsignia
  conPunto?: boolean
  alto?: number
  /** Una flecha dentro de la etiqueta, cuando abre algo (el estado de la unidad abre el turno). */
  conFlecha?: boolean
  children: ReactNode
}

/** Etiqueta de estado. Tamagui no trae una, así que se arma con sus componentes base. */
export function Insignia({ tono, conPunto = false, alto = 28, conFlecha = false, children }: Props) {
  const tema = useTheme()
  const colores = TONOS[tono]
  const grande = alto >= 36
  return (
    <XStack
      self="flex-start"
      items="center"
      gap={grande ? 8 : 6}
      height={alto}
      px={grande ? 14 : alto > 24 ? 12 : 8}
      rounded={999}
      bg={colores.fondo}
    >
      {conPunto ? <XStack width={grande ? 9 : 7} height={grande ? 9 : 7} rounded={999} bg={colores.punto} /> : null}
      <Text color={colores.texto} fontSize={grande ? 15 : alto > 24 ? 13 : 12} fontWeight={grande ? '600' : '500'}>
        {children}
      </Text>
      {conFlecha ? <Feather name="chevron-down" size={16} color={tema[colores.texto.slice(1) as 'texto']?.val} /> : null}
    </XStack>
  )
}
