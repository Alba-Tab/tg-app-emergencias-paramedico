import type React from 'react'
import { Text, XStack, YStack } from 'tamagui'

import { textoOtrasUnidades } from '@/features/incidentes/cercania'
import type { Distancia } from '@/shared/formato/distancia'
import { duracionDesde, horaCorta } from '@/shared/formato/tiempo'
import { Insignia } from '@/shared/ui/Insignia'

import type { Atencion } from './api'

type Props = {
  atencion: Atencion
  /** Dirección del lugar al que va: es lo que el paramédico le lee al conductor, que no tiene la app. */
  lugar: string
  /** En un traslado, lo que ayuda a encontrar el lugar: la referencia del origen o el área del destino. */
  referencia: string | null
  distancia: Distancia | null
  unidadesAcudiendo: number
  ahora: number
  /** Botones a la derecha, como "Más opciones": van dentro del encabezado y no flotan sobre el mapa. */
  acciones?: React.ReactNode
}

/**
 * Encabezado oscuro de la atención en curso, fijo arriba y fuera del mapa. En camino manda la dirección; después, desde cuándo va cada hito. En un
 * traslado se va dos veces a un lugar conocido: al origen a buscar al paciente y, con él a bordo, al destino.
 */
export function TarjetaDeAtencion({ atencion, lugar, referencia, distancia, unidadesAcudiendo, ahora, acciones }: Props) {
  const esTraslado = atencion.traslado !== null
  const enElLugar = atencion.estado === 'EN_EL_LUGAR'
  const deCamino = atencion.estado === 'EN_CAMINO' || (esTraslado && atencion.estado === 'PACIENTE_RECOGIDO')

  // Un switch y no una cadena de ternarios: así agregar un estado obliga a decidir qué dice la tarjeta.
  const { encabezado, titulo } = ((): { encabezado: string; titulo: string } => {
    switch (atencion.estado) {
      case 'EN_CAMINO':
        return { encabezado: esTraslado ? 'Vas al origen' : 'Vas a', titulo: lugar }
      case 'EN_EL_LUGAR':
        return {
          encabezado: `${esTraslado ? 'Traslado' : 'Atención'} en curso · ${atencion.placa}`,
          titulo: `${esTraslado ? 'En el origen' : 'En el lugar'} desde las ${horaCorta(atencion.horaLlegada ?? atencion.horaToma)}`,
        }
      case 'PACIENTE_RECOGIDO':
        return {
          encabezado: `Paciente a bordo desde las ${horaCorta(atencion.horaRecogida ?? atencion.horaToma)} · ${atencion.placa}`,
          // En un traslado el destino se conoce desde antes de salir: se dice cuál es.
          titulo: esTraslado ? lugar : 'En traslado',
        }
      case 'EN_HOSPITAL':
        return {
          encabezado: `Llegaste a las ${horaCorta(atencion.horaLlegadaHospital ?? atencion.horaToma)} · ${atencion.placa}`,
          titulo: 'En el destino',
        }
      case 'SIN_TRASLADO':
        return { encabezado: `Atención terminada · ${atencion.placa}`, titulo: 'Sin traslado' }
      default:
        // Entregado y cancelada: la atención terminó pero la unidad sigue tomada hasta liberarse.
        return { encabezado: `Atención terminada · ${atencion.placa}`, titulo: 'Paciente entregado' }
    }
  })()

  // Debajo del lugar, mientras se va hacia él: en una emergencia, quién más va; en un traslado, lo que ayuda a dar con
  // la puerta. La distancia va aparte, grande, a la derecha.
  const detalle = esTraslado ? referencia : textoOtrasUnidades(unidadesAcudiendo)
  const tiempoEnEtapa =
    atencion.estado === 'PACIENTE_RECOGIDO'
      ? duracionDesde(atencion.horaRecogida ?? atencion.horaToma, ahora)
      : atencion.estado === 'EN_HOSPITAL'
        ? duracionDesde(atencion.horaLlegadaHospital ?? atencion.horaToma, ahora)
        : null
  const sinLiberar =
    atencion.horaLiberacion === null && (atencion.estado === 'PACIENTE_ENTREGADO' || atencion.estado === 'SIN_TRASLADO')
  // Verde cuando ya llegó, ámbar mientras va o espera algo: el color del encabezado dice la etapa sin leer.
  const colorEncabezado = enElLugar || atencion.estado === 'EN_HOSPITAL' ? '#4ADE80' : '#FBBF24'

  return (
    <XStack items="center" gap={12} px={20} pr={16} py={12} bg={FONDO}>
      <YStack gap={2} flex={1} minW={0}>
        <XStack items="center" gap={6}>
          <XStack width={8} height={8} rounded={999} bg={colorEncabezado} />
          <Text color={colorEncabezado} fontSize={13} fontWeight="600" numberOfLines={1}>
            {encabezado}
          </Text>
        </XStack>
        <Text color="#FFFFFF" fontSize={deCamino ? 19 : 18} lineHeight={deCamino ? 24 : 23} fontWeight="600" numberOfLines={2}>
          {titulo}
        </Text>
        {deCamino && detalle ? (
          <Text color="#D4D4D8" fontSize={13} numberOfLines={1}>
            {detalle}
          </Text>
        ) : null}
      </YStack>

      {deCamino && distancia ? (
        <YStack items="flex-end">
          <Text color="#FBBF24" fontSize={24} lineHeight={26} fontWeight="600" fontFamily="$mono">
            {distancia.valor}
          </Text>
          <Text color="#D4D4D8" fontSize={13}>
            {distancia.unidad}
          </Text>
        </YStack>
      ) : null}
      {!deCamino && tiempoEnEtapa ? <Insignia tono="ambar">{tiempoEnEtapa}</Insignia> : null}
      {/* La unidad sigue tomada mientras no se libere: el encabezado tiene que decirlo. */}
      {sinLiberar ? <Insignia tono="ambar">Sin liberar</Insignia> : null}
      {acciones}
    </XStack>
  )
}

/** Fijo en claro y en oscuro: el encabezado de la atención se lee igual a pleno sol y de noche. */
const FONDO = '#18181B'
