import { useQuery } from '@tanstack/react-query'
import type { LayoutChangeEvent } from 'react-native'
import { Paragraph, Text, XStack, YStack } from 'tamagui'

import { formatearDistancia } from '@/shared/formato/distancia'
import { duracionDesde } from '@/shared/formato/tiempo'

import { estaAbandonado } from './abandono'
import { textoUnidadesEnCamino, type IncidenteCercano } from './cercania'
import { tituloDelLugar } from './direcciones'
import { EtiquetaPrioridad } from './EtiquetaPrioridad'
import { direccionIncidenteQuery } from './queries'

type Props = IncidenteCercano & {
  /** Su número en la lista, el mismo que lleva su marcador en el mapa. */
  numero: number
  ahora: number
  seleccionada?: boolean
  onLayout?: (evento: LayoutChangeEvent) => void
  onPress: () => void
}

function Chip({ texto, aviso = false }: { texto: string; aviso?: boolean }) {
  return (
    <Text
      px={9}
      py={4}
      rounded={999}
      bg={aviso ? '$enAtencionTinte' : '$fondo'}
      color={aviso ? '$enAtencionTexto' : '$textoSecundario'}
      fontSize={12}
      fontWeight="600"
      overflow="hidden"
    >
      {texto}
    </Text>
  )
}

/**
 * PB-03 R2: el lugar y a qué distancia, lo que reportaron, y en etiquetas cuántos son y si va alguien. Del suceso no
 * se sabe el tipo antes de tomarlo: va la primera descripción.
 */
export function TarjetaIncidente({ incidente, distanciaM, numero, ahora, seleccionada = false, onLayout, onPress }: Props) {
  const direccion = useQuery(direccionIncidenteQuery(incidente)).data
  const distancia = distanciaM === null ? null : formatearDistancia(distanciaM)
  const titulo = tituloDelLugar(direccion, distancia)
  const descripcion = incidente.descripciones[0]
  const abandonado = estaAbandonado(incidente, ahora)
  const personas = incidente.cantidadAfectados

  return (
    <XStack
      role="button"
      aria-label={`${numero}. ${titulo}`}
      aria-selected={seleccionada}
      gap={14}
      p={seleccionada ? 13 : 14}
      rounded={16}
      borderWidth={seleccionada ? 2 : 1}
      borderColor={seleccionada ? '$primario' : '$borde'}
      bg="$superficie"
      pressStyle={{ opacity: 0.8 }}
      onLayout={onLayout}
      onPress={onPress}
    >
      <YStack
        width={36}
        height={36}
        shrink={0}
        rounded={999}
        bg={abandonado ? '$enAtencion' : '$primario'}
        items="center"
        justify="center"
      >
        <Text color="#FFFFFF" fontSize={15} fontWeight="600">
          {numero}
        </Text>
      </YStack>

      <YStack flex={1} minW={0} gap={6}>
        <XStack justify="space-between" gap={8}>
          <Text flex={1} color="$texto" fontSize={16} lineHeight={21} fontWeight="600" numberOfLines={2}>
            {titulo}
          </Text>
          {distancia && direccion ? (
            <Text color="$texto" fontSize={15} lineHeight={21} fontWeight="600" fontFamily="$mono">
              {`${distancia.valor} ${distancia.unidad}`}
            </Text>
          ) : null}
        </XStack>
        {descripcion ? (
          <Paragraph color="$textoSecundario" fontSize={14} lineHeight={19} numberOfLines={1}>
            {`«${descripcion}»`}
          </Paragraph>
        ) : null}
        <XStack flexWrap="wrap" gap={6}>
          {incidente.prioridad ? <EtiquetaPrioridad prioridad={incidente.prioridad} compacta /> : null}
          {personas == null ? null : <Chip texto={personas === 1 ? '1 persona' : `${personas} personas`} />}
          {incidente.unidadesAcudiendo === 0 ? (
            <Chip
              texto={`Sin unidad hace ${duracionDesde(incidente.fechaHoraCreacion, ahora)}`}
              aviso={abandonado}
            />
          ) : (
            <Chip texto={textoUnidadesEnCamino(incidente.unidadesAcudiendo)} />
          )}
        </XStack>
      </YStack>
    </XStack>
  )
}
