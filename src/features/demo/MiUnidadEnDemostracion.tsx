import { Marker } from 'react-native-maps'
import { YStack } from 'tamagui'

import type { Coordenadas } from '@/shared/formato/distancia'

import { DEMO } from './bandera'
import { useSimulador } from './simulador'

/**
 * Si el mapa debe dibujar la unidad a mano. El punto azul de `showsUserLocation` lo pone el sistema con el GPS real
 * del teléfono, así que con un recorrido de demostración cargado quedaría quieto donde está el teléfono mientras la
 * ambulancia avanza por el recorrido. Sin demostración el punto azul es el de siempre.
 */
export function useUnidadDibujadaAMano() {
  const simulador = useSimulador()
  return DEMO && simulador.recorrido !== null
}

/** La unidad en la posición del recorrido de demostración, con el aspecto del punto azul del sistema. */
export function MiUnidadEnDemostracion({ posicion }: { posicion: Coordenadas }) {
  return (
    <Marker
      coordinate={{ latitude: posicion.latitud, longitude: posicion.longitud }}
      anchor={{ x: 0.5, y: 0.5 }}
      zIndex={10}
      title="Tu unidad"
    >
      {/* El azul no es del tema: es el del punto de ubicación del sistema, al que reemplaza mientras dura la demostración. */}
      <YStack width={22} height={22} rounded={999} bg="#1A73E8" borderWidth={3} borderColor="#FFFFFF" />
    </Marker>
  )
}
