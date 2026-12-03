import Feather from '@expo/vector-icons/Feather'
import { router } from 'expo-router'
import { useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, useColorScheme } from 'react-native'
import MapView from 'react-native-maps'
import { H2, Paragraph, Spinner, Text, XStack, YStack, useTheme } from 'tamagui'

import { MiUnidadEnDemostracion, useUnidadDibujadaAMano } from '@/features/demo/MiUnidadEnDemostracion'
import { leerPosicionActual, usePosicionActual } from '@/features/posicion/posicionActual'
import type { Ambulancia } from '@/features/servicio/api'
import { TarjetaDeTurno } from '@/features/servicio/TarjetaDeTurno'
import { CENTRO_POR_DEFECTO, DELTA_BARRIO, DELTA_CIUDAD, regionAlrededorDe } from '@/shared/mapa/region'
import { useAhora } from '@/shared/reloj/useAhora'

import { estaAbandonado } from './abandono'
import { ordenarPorCercania } from './cercania'
import { useIncidentesAbiertos } from './incidentesAbiertos'
import { MarcadorIncidente } from './MarcadorIncidente'
import { TarjetaIncidente } from './TarjetaIncidente'

const ALTO_MAPA = 250

type Orden = 'cerca' | 'espera'

type Props = {
  ambulancia: Ambulancia
  nombreParamedico: string
  /** Desde cuándo está en turno, para la hoja que se abre desde el encabezado. */
  inicioTurno: string
}

function abrirIncidente(id: number) {
  router.push({ pathname: '/incidente/[id]', params: { id: String(id) } })
}

function tituloLista(cantidad: number) {
  if (cantidad === 0) {
    return 'Sin emergencias abiertas'
  }
  return cantidad === 1 ? '1 emergencia abierta' : `${cantidad} emergencias abiertas`
}

/**
 * PB-03 CA-01 a CA-03 y CA-06: todas las emergencias abiertas en el mapa y en la lista, actualizadas en tiempo real.
 * El mapa queda fijo arriba y la lista debajo, con el mismo número en cada marcador y su tarjeta. La lista se ordena
 * por cercanía o por quién lleva más tiempo esperando; el orden no filtra (PB-03 R1).
 */
export function MapaDeIncidentes({ ambulancia, nombreParamedico, inicioTurno }: Props) {
  const tema = useTheme()
  const esquema = useColorScheme() === 'dark' ? 'dark' : 'light'
  const mapa = useRef<MapView>(null)
  const lista = useRef<ScrollView>(null)
  /** Dónde empieza cada tarjeta dentro de la lista, para traer a la vista la del marcador tocado. */
  const desplazamientos = useRef(new Map<number, number>())
  const posicion = usePosicionActual()
  const unidadAMano = useUnidadDibujadaAMano()
  const { cargando, error, incidentes } = useIncidentesAbiertos()
  const ahora = useAhora()

  const [regionInicial] = useState(() => {
    const conocida = leerPosicionActual()
    return regionAlrededorDe(conocida ?? CENTRO_POR_DEFECTO, conocida ? DELTA_BARRIO : DELTA_CIUDAD)
  })
  const centradoEnPosicion = useRef(leerPosicionActual() !== null)
  const [mapaListo, setMapaListo] = useState(false)
  const [seleccionado, setSeleccionado] = useState<number | null>(null)
  const [orden, setOrden] = useState<Orden>('cerca')

  useEffect(() => {
    // La primera vez que llega la posición, el mapa se centra en el paramédico. Antes de onMapReady no hay que moverlo.
    if (mapaListo && posicion && !centradoEnPosicion.current) {
      centradoEnPosicion.current = true
      mapa.current?.animateToRegion(regionAlrededorDe(posicion, DELTA_BARRIO), 600)
    }
  }, [mapaListo, posicion])

  function seleccionar(incidenteId: number) {
    setSeleccionado(incidenteId)
    const y = desplazamientos.current.get(incidenteId)
    if (y !== undefined) {
      lista.current?.scrollTo({ y: Math.max(0, y - 8), animated: true })
    }
  }

  const cercanos = ordenarPorCercania(incidentes, posicion)
  const ordenados =
    orden === 'cerca'
      ? cercanos
      : [...cercanos].sort((a, b) => a.incidente.fechaHoraCreacion.localeCompare(b.incidente.fechaHoraCreacion))

  return (
    <YStack flex={1} bg="$fondo">
      <TarjetaDeTurno ambulancia={ambulancia} nombreParamedico={nombreParamedico} inicioTurno={inicioTurno} />

      <YStack height={ALTO_MAPA} shrink={0}>
        <MapView
          ref={mapa}
          style={StyleSheet.absoluteFill}
          initialRegion={regionInicial}
          onMapReady={() => setMapaListo(true)}
          onPress={() => setSeleccionado(null)}
          showsUserLocation={!unidadAMano}
          showsMyLocationButton={false}
          toolbarEnabled={false}
          rotateEnabled={false}
          pitchEnabled={false}
          userInterfaceStyle={esquema}
        >
          {unidadAMano && posicion ? <MiUnidadEnDemostracion posicion={posicion} /> : null}
          {ordenados.map(({ incidente }, indice) => (
            <MarcadorIncidente
              key={incidente.id}
              incidente={incidente}
              numero={indice + 1}
              destacado={seleccionado === incidente.id}
              abandonado={estaAbandonado(incidente, ahora)}
              onPress={() => seleccionar(incidente.id)}
            />
          ))}
        </MapView>
        {posicion ? (
          <YStack
            role="button"
            aria-label="Centrar en mi unidad"
            position="absolute"
            r={12}
            b={12}
            width={44}
            height={44}
            rounded={12}
            borderWidth={1}
            borderColor="$borde"
            bg="$superficie"
            items="center"
            justify="center"
            pressStyle={{ opacity: 0.8 }}
            onPress={() => mapa.current?.animateToRegion(regionAlrededorDe(posicion, DELTA_BARRIO), 400)}
          >
            <Feather name="navigation" size={20} color={tema.texto?.val} />
          </YStack>
        ) : null}
      </YStack>

      <YStack flex={1} minH={0} gap={12} pt={16} px={16}>
        <XStack items="center" justify="space-between" gap={12} px={4}>
          <H2 flex={1} color="$texto" fontSize={20} lineHeight={26} fontWeight="600">
            {cargando ? 'Emergencias abiertas' : tituloLista(ordenados.length)}
          </H2>
          {ordenados.length > 1 ? (
            <XStack p={3} rounded={10} bg="$borde" role="tablist" aria-label="Ordenar">
              {(
                [
                  ['cerca', 'Cerca'],
                  ['espera', 'Espera'],
                ] as const
              ).map(([valor, texto]) => {
                const elegido = orden === valor
                return (
                  <YStack
                    key={valor}
                    role="tab"
                    aria-selected={elegido}
                    height={36}
                    px={12}
                    rounded={8}
                    justify="center"
                    bg={elegido ? '$superficie' : 'transparent'}
                    onPress={() => setOrden(valor)}
                  >
                    <Text color={elegido ? '$texto' : '$textoSecundario'} fontSize={13} fontWeight="600">
                      {texto}
                    </Text>
                  </YStack>
                )
              })}
            </XStack>
          ) : null}
        </XStack>

        {cargando ? (
          <XStack items="center" gap={10} px={4} py={12}>
            <Spinner color="$primario" />
            <Paragraph color="$textoSecundario" fontSize={15}>
              Conectando…
            </Paragraph>
          </XStack>
        ) : error ? (
          <Paragraph color="$textoSecundario" fontSize={15} lineHeight={21} px={4} py={12}>
            No pudimos recibir las emergencias en tiempo real. Revisa tu conexión.
          </Paragraph>
        ) : ordenados.length === 0 ? (
          <Paragraph color="$textoSecundario" fontSize={15} lineHeight={21} px={4} py={12}>
            Te avisamos apenas entre una, aunque tengas la app cerrada.
          </Paragraph>
        ) : (
          <ScrollView ref={lista} contentContainerStyle={{ gap: 10, paddingBottom: 16 }}>
            {ordenados.map((cercano, indice) => (
              <TarjetaIncidente
                key={cercano.incidente.id}
                {...cercano}
                numero={indice + 1}
                ahora={ahora}
                seleccionada={seleccionado === cercano.incidente.id}
                onLayout={(evento) => desplazamientos.current.set(cercano.incidente.id, evento.nativeEvent.layout.y)}
                onPress={() => abrirIncidente(cercano.incidente.id)}
              />
            ))}
          </ScrollView>
        )}
      </YStack>
    </YStack>
  )
}
