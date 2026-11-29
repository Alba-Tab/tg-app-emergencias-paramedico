import { Text, XStack } from 'tamagui'

import type { Prioridad } from '@/features/asignacion/api'

/** Lo que la norma le pide a la unidad según la prioridad del caso. El color nunca va solo. */
const TEXTO_DE_PRIORIDAD: Record<Prioridad, string> = {
  ROJA: 'Prioridad roja: salir de inmediato',
  AMARILLA: 'Prioridad amarilla: salir rápido',
  VERDE: 'Prioridad verde',
}

const TEXTO_CORTO: Record<Prioridad, string> = { ROJA: 'Roja', AMARILLA: 'Amarilla', VERDE: 'Verde' }

const COLOR_DE_PRIORIDAD = { ROJA: '$primario', AMARILLA: '$enAtencion', VERDE: '$disponible' } as const

type Props = {
  prioridad: Prioridad
  /** Solo el color y su nombre, para filas y encabezados donde no entra lo que pide la norma. */
  compacta?: boolean
}

/**
 * La prioridad del caso (P1 roja, P2 amarilla, P3 verde). La fija el protocolo de la central con lo que contesta el
 * ciudadano y solo sube, así que puede aparecer o cambiar después de aceptar.
 */
export function EtiquetaPrioridad({ prioridad, compacta = false }: Props) {
  return (
    <XStack
      self="flex-start"
      items="center"
      gap={compacta ? 6 : 8}
      px={compacta ? 10 : 12}
      py={compacta ? 4 : 8}
      rounded={999}
      bg={COLOR_DE_PRIORIDAD[prioridad]}
    >
      <XStack width={compacta ? 7 : 8} height={compacta ? 7 : 8} rounded={999} bg="$primarioTexto" />
      <Text color="$primarioTexto" fontSize={compacta ? 13 : 15} lineHeight={compacta ? 17 : 20} fontWeight="600">
        {compacta ? `Prioridad ${TEXTO_CORTO[prioridad].toLowerCase()}` : TEXTO_DE_PRIORIDAD[prioridad]}
      </Text>
    </XStack>
  )
}
