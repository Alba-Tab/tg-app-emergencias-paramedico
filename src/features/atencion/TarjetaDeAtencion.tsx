import type React from 'react'
import { Text, XStack, YStack } from 'tamagui'

import type { Prioridad } from '@/features/asignacion/api'
import { textoOtrasUnidades } from '@/features/incidentes/cercania'
import { EtiquetaPrioridad } from '@/features/incidentes/EtiquetaPrioridad'
import type { Distancia } from '@/shared/formato/distancia'
import { horaCorta } from '@/shared/formato/tiempo'

import type { Atencion } from './api'

type Props = {
  atencion: Atencion
  /** Dirección del lugar al que va: es lo que el paramédico le lee al conductor, que no tiene la app. */
  lugar: string
  /** En un traslado, lo que ayuda a encontrar el lugar: la referencia del origen o el área del destino. */
  referencia: string | null
  distancia: Distancia | null
  /** Con el paciente a bordo en una emergencia: a cuánto queda el centro de salud más cercano. */
  distanciaAlCentro?: Distancia | null
  /** La del incidente en vivo: puede aparecer o subir durante la atención, con lo que va contestando el ciudadano. */
  prioridad?: Prioridad
  unidadesAcudiendo: number
  /** Botones a la derecha, como "Más opciones": van dentro del encabezado y no flotan sobre el mapa. */
  acciones?: React.ReactNode
}

/**
 * Encabezado oscuro de la atención en curso, fijo arriba y fuera del mapa. En camino manda la dirección; después, desde cuándo va cada hito. En un
 * traslado se va dos veces a un lugar conocido: al origen a buscar al paciente y, con él a bordo, al destino.
 */
export function TarjetaDeAtencion({
  atencion,
  lugar,
  referencia,
  distancia,
  distanciaAlCentro = null,
  prioridad,
  unidadesAcudiendo,
  acciones,
}: Props) {
  const esTraslado = atencion.traslado !== null
  const deCamino = atencion.estado === 'EN_CAMINO' || (esTraslado && atencion.estado === 'PACIENTE_RECOGIDO')
  const sinLiberar =
    atencion.horaLiberacion === null && (atencion.estado === 'PACIENTE_ENTREGADO' || atencion.estado === 'SIN_TRASLADO')

  // Arriba la etapa y desde cuándo, abajo grande adónde se va o qué toca: lo que el paramédico le dice al conductor.
  // Un switch y no una cadena de ternarios: así agregar un estado obliga a decidir qué dice el encabezado.
  const { encabezado, titulo, tono } = ((): { encabezado: string; titulo: string; tono: Tono } => {
    switch (atencion.estado) {
      case 'EN_CAMINO':
        return { encabezado: esTraslado ? 'Vas al origen' : 'Vas a', titulo: lugar, tono: 'neutro' }
      case 'EN_EL_LUGAR':
        return {
          encabezado: `${esTraslado ? 'En el origen' : 'En el lugar'} desde las ${horaCorta(atencion.horaLlegada ?? atencion.horaToma)}`,
          titulo: lugar,
          tono: 'verde',
        }
      case 'PACIENTE_RECOGIDO':
        return {
          encabezado: `Paciente a bordo · ${horaCorta(atencion.horaRecogida ?? atencion.horaToma)}`,
          // En un traslado el destino se conoce desde antes de salir: se dice cuál es.
          titulo: esTraslado ? lugar : 'Rumbo a un centro de salud',
          tono: 'verde',
        }
      case 'EN_HOSPITAL':
        return {
          encabezado: `Llegaste a las ${horaCorta(atencion.horaLlegadaHospital ?? atencion.horaToma)}`,
          titulo: 'En el destino',
          tono: 'verde',
        }
      default:
        // Entregado, sin traslado y cancelada: la atención terminó pero la unidad sigue tomada hasta liberarse.
        return {
          encabezado: sinLiberar ? 'Unidad ocupada' : `Atención terminada · ${atencion.placa}`,
          titulo: atencion.estado === 'SIN_TRASLADO' ? 'Terminó sin traslado' : 'Atención terminada',
          tono: 'ambar',
        }
    }
  })()

  // Debajo del lugar, mientras se va hacia él: en una emergencia, quién más va; en un traslado, lo que ayuda a dar con
  // la puerta. La distancia va aparte, grande, a la derecha.
  const detalle = esTraslado ? referencia : textoOtrasUnidades(unidadesAcudiendo)
  const aLaDerecha = deCamino
    ? distancia && { valor: distancia.valor, pie: distancia.unidad }
    : atencion.estado === 'PACIENTE_RECOGIDO' && distanciaAlCentro
      ? { valor: `${distanciaAlCentro.valor} ${distanciaAlCentro.unidad}`, pie: 'al más cercano' }
      : null
  const color = COLORES[tono]

  return (
    <XStack items="center" gap={12} px={20} pr={16} py={12} bg={FONDO}>
      <YStack gap={2} flex={1} minW={0}>
        <XStack items="center" gap={6}>
          {tono === 'neutro' ? null : <XStack width={8} height={8} rounded={999} bg={color} />}
          <Text color={color} fontSize={14} fontWeight="600" numberOfLines={1}>
            {encabezado}
          </Text>
        </XStack>
        <Text color="#FFFFFF" fontSize={20} lineHeight={25} fontWeight="600" numberOfLines={2}>
          {titulo}
        </Text>
        {atencion.estado === 'EN_CAMINO' && detalle ? (
          <Text color="#D4D4D8" fontSize={13} numberOfLines={1}>
            {detalle}
          </Text>
        ) : null}
        {prioridad ? (
          <YStack pt={4}>
            <EtiquetaPrioridad prioridad={prioridad} compacta />
          </YStack>
        ) : null}
      </YStack>

      {aLaDerecha ? (
        <YStack items="flex-end">
          <Text color="#FBBF24" fontSize={26} lineHeight={30} fontWeight="600" fontFamily="$mono">
            {aLaDerecha.valor}
          </Text>
          <Text color="#D4D4D8" fontSize={13}>
            {aLaDerecha.pie}
          </Text>
        </YStack>
      ) : null}
      {acciones}
    </XStack>
  )
}

type Tono = 'neutro' | 'verde' | 'ambar'

/** Gris mientras se va, verde desde que se llegó, ámbar con la unidad todavía tomada al terminar. */
const COLORES = { neutro: '#D4D4D8', verde: '#4ADE80', ambar: '#FBBF24' } as const satisfies Record<Tono, string>

/** Fijo en claro y en oscuro: el encabezado de la atención se lee igual a pleno sol y de noche. */
const FONDO = '#18181B'
