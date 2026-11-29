import Feather from '@expo/vector-icons/Feather'
import { useQuery } from '@tanstack/react-query'
import { router, useLocalSearchParams } from 'expo-router'
import type { ReactNode } from 'react'
import { ScrollView, useColorScheme } from 'react-native'
import MapView from 'react-native-maps'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, H1, Paragraph, Text, XStack, YStack, useTheme } from 'tamagui'

import { usePosicionActual } from '@/features/posicion/posicionActual'
import { distanciaEnMetros, formatearDistancia } from '@/shared/formato/distancia'
import { duracionLarga } from '@/shared/formato/tiempo'
import { DELTA_CALLE, regionAlrededorDe } from '@/shared/mapa/region'
import { useAhora } from '@/shared/reloj/useAhora'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'
import { PantallaDeEstado } from '@/shared/ui/PantallaDeEstado'

import { estaAbandonado } from './abandono'
import type { IncidenteAbierto } from './api'
import { textoPersonasAfectadas, textoUnidadesEnCamino } from './cercania'
import { tituloDelLugar } from './direcciones'
import { EtiquetaPrioridad } from './EtiquetaPrioridad'
import { useIncidentesAbiertos } from './incidentesAbiertos'
import { MarcadorIncidente } from './MarcadorIncidente'
import { direccionIncidenteQuery } from './queries'

export function volverAlMapa() {
  if (router.canGoBack()) {
    router.back()
  } else {
    router.replace('/')
  }
}

type Props = {
  /** Acciones al pie del detalle, por ejemplo tomar el incidente (PB-04). */
  acciones?: (incidente: IncidenteAbierto) => ReactNode
}

/** PB-03 CA-05: todo lo que se sabe de la emergencia antes de decidir si acudir. */
export function PantallaIncidente({ acciones }: Props) {
  const { id } = useLocalSearchParams<{ id: string }>()
  const { cargando, incidentes } = useIncidentesAbiertos()
  const incidente = incidentes.find((abierto) => abierto.id === Number(id))

  if (cargando) {
    return <PantallaDeEstado cargando />
  }

  if (!incidente) {
    // PB-03 R6: al pasar a un estado final, el incidente deja de publicarse.
    return (
      <PantallaDeEstado titulo="Esta emergencia ya se cerró" descripcion="Ya no está abierta, así que no aparece en el mapa.">
        <BotonPrincipal onPress={volverAlMapa}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Volver al mapa
          </Button.Text>
        </BotonPrincipal>
      </PantallaDeEstado>
    )
  }

  return <DetalleIncidente incidente={incidente} acciones={acciones?.(incidente)} />
}

function DetalleIncidente({ incidente, acciones }: { incidente: IncidenteAbierto; acciones: ReactNode }) {
  const margenes = useSafeAreaInsets()
  const esquema = useColorScheme() === 'dark' ? 'dark' : 'light'
  const tema = useTheme()
  const posicion = usePosicionActual()
  const ahora = useAhora()
  const direccion = useQuery(direccionIncidenteQuery(incidente)).data

  const distancia = posicion ? formatearDistancia(distanciaEnMetros(posicion, incidente)) : null
  const abandonado = estaAbandonado(incidente, ahora)
  const tiempo =
    incidente.unidadesAcudiendo === 0
      ? `Sin unidades hace ${duracionLarga(incidente.fechaHoraCreacion, ahora)}`
      : `hace ${duracionLarga(incidente.fechaHoraCreacion, ahora)}`
  const acuden = textoUnidadesEnCamino(incidente.unidadesAcudiendo)

  return (
    <YStack flex={1} bg="$fondo">
      <YStack height="38%">
        <MapView
          style={{ flex: 1 }}
          initialRegion={regionAlrededorDe(incidente, DELTA_CALLE)}
          showsUserLocation
          showsMyLocationButton={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          userInterfaceStyle={esquema}
        >
          <MarcadorIncidente incidente={incidente} destacado abandonado={abandonado} />
        </MapView>
        <Button
          position="absolute"
          t={margenes.top + 12}
          l={16}
          width={48}
          height={48}
          p={0}
          rounded={999}
          bg="$superficie"
          borderWidth={0}
          elevation={4}
          aria-label="Volver al mapa"
          onPress={volverAlMapa}
        >
          <Feather name="chevron-left" size={24} color={tema.texto?.val} />
        </Button>
      </YStack>

      <YStack flex={1} mt={-22} borderTopLeftRadius={22} borderTopRightRadius={22} bg="$superficie" overflow="hidden">
        <ScrollView contentContainerStyle={{ padding: 20, gap: 18 }}>
          <YStack gap={5}>
            {/* El título es el lugar: es lo primero que necesita para decidir. */}
            <H1 color="$texto" fontSize={24} lineHeight={30} fontWeight="600">
              {tituloDelLugar(direccion, distancia)}
            </H1>
            <Text
              color={abandonado ? '$enAtencionTexto' : '$textoSecundario'}
              fontSize={15}
              lineHeight={21}
              fontWeight={abandonado ? '600' : '400'}
            >
              {[distancia ? `A ${distancia.valor} ${distancia.unidad} en línea recta` : null, tiempo].filter(Boolean).join(' · ')}
            </Text>
          </YStack>

          {/* Lo decisivo arriba del todo: si ya va alguien y cuántos afectados hay (PB-03 R2). */}
          {incidente.prioridad ? <EtiquetaPrioridad prioridad={incidente.prioridad} /> : null}

          <XStack gap={12} px={14} py={14} rounded={14} bg="$fondo">
            <XStack flex={1} items="center" gap={8}>
              <Feather name="truck" size={18} color={tema.textoSecundario?.val} />
              <Text flex={1} color="$texto" fontSize={16} lineHeight={21} fontWeight="600">
                {acuden.charAt(0).toUpperCase() + acuden.slice(1)}
              </Text>
            </XStack>
            <XStack flex={1} items="center" gap={8}>
              <Feather name="users" size={18} color={tema.textoSecundario?.val} />
              <Text flex={1} color="$texto" fontSize={16} lineHeight={21} fontWeight="600">
                {textoPersonasAfectadas(incidente.cantidadAfectados)}
              </Text>
            </XStack>
          </XStack>

          {/* Antes de tomarlo el servidor no da el resumen ni las evidencias (403): se dice una vez y sin títulos. El mapa
              y la lista tampoco marcan qué incidentes lo tienen, para no empujar a elegir unos sobre otros. */}
          <XStack gap={10} p={14} rounded={14} borderWidth={1} borderStyle="dashed" borderColor="$bordeFuerte">
            <Feather name="lock" size={16} color={tema.textoSecundario?.val} style={{ marginTop: 2 }} />
            <Paragraph flex={1} color="$textoSecundario" fontSize={15} lineHeight={21}>
              Lo que se sabe del incidente y lo que mandaron se ve mientras tu unidad lo atiende.
            </Paragraph>
          </XStack>

          <YStack gap={10}>
            <Text color="$texto" fontSize={18} fontWeight="600">
              Lo que reportaron
            </Text>
            {incidente.descripciones.length === 0 ? (
              <Paragraph color="$textoSecundario" fontSize={15} lineHeight={22}>
                Todavía no dijeron qué pasó.
              </Paragraph>
            ) : (
              incidente.descripciones.map((descripcion, indice) => (
                <Paragraph
                  key={indice}
                  color="$texto"
                  fontSize={15}
                  lineHeight={22}
                  px={14}
                  py={12}
                  rounded={12}
                  borderWidth={1}
                  borderColor="$borde"
                >
                  {descripcion}
                </Paragraph>
              ))
            )}
          </YStack>

          {/* Aire antes del pie: el botón no queda donde el dedo acaba de tocar la tarjeta para entrar. */}
          <YStack height={24} />
        </ScrollView>

        {acciones ? (
          <XStack px={20} pt={20} pb={margenes.bottom + 16} borderTopWidth={1} borderColor="$borde">
            <YStack flex={1} gap={10}>
              {acciones}
            </YStack>
          </XStack>
        ) : (
          <YStack height={margenes.bottom} />
        )}
      </YStack>
    </YStack>
  )
}
