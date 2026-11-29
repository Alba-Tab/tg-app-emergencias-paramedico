import Feather from '@expo/vector-icons/Feather'
import { Text, XStack, YStack } from 'tamagui'

import { horaCorta } from '@/shared/formato/tiempo'

import type { Atencion, EstadoAtencion } from './api'

type Hito = {
  estado: EstadoAtencion
  titulo: string
  /** Para la fila de hitos, donde cinco tienen que entrar a lo ancho. */
  corto: string
  hora: (atencion: Atencion) => string | null
  textoHora: string
}

/** ME-1: los hitos van en este orden, sin saltos ni retrocesos (PB-05 R1). */
const HITOS_TRASLADO: Hito[] = [
  { estado: 'EN_CAMINO', titulo: 'En camino', corto: 'En camino', hora: (a) => a.horaToma, textoHora: 'Tomado a las' },
  { estado: 'EN_EL_LUGAR', titulo: 'En el lugar', corto: 'En el lugar', hora: (a) => a.horaLlegada, textoHora: 'Llegada a las' },
  { estado: 'PACIENTE_RECOGIDO', titulo: 'Paciente recogido', corto: 'A bordo', hora: (a) => a.horaRecogida, textoHora: 'Recogido a las' },
  { estado: 'EN_HOSPITAL', titulo: 'En el destino', corto: 'Destino', hora: (a) => a.horaLlegadaHospital, textoHora: 'Llegada a las' },
  { estado: 'PACIENTE_ENTREGADO', titulo: 'Paciente entregado', corto: 'Entrega', hora: (a) => a.horaEntrega, textoHora: 'Entregado a las' },
]

/** La salida que no traslada a nadie se corta en el lugar: nunca hubo paciente a bordo ni hospital. */
const HITOS_SIN_TRASLADO: Hito[] = [
  HITOS_TRASLADO[0],
  HITOS_TRASLADO[1],
  { estado: 'SIN_TRASLADO', titulo: 'Terminó sin traslado', corto: 'Sin traslado', hora: (a) => a.horaSinTraslado, textoHora: 'Cerrada a las' },
]

/**
 * En un traslado programado los mismos hitos se dicen con origen y destino, y la toma es una asignación: el viaje no
 * se eligió, lo mandó la central.
 */
const EN_UN_TRASLADO: Partial<Record<EstadoAtencion, Pick<Hito, 'titulo' | 'textoHora'> & Partial<Pick<Hito, 'corto'>>>> = {
  EN_CAMINO: { titulo: 'En camino al origen', textoHora: 'Asignado a las' },
  EN_EL_LUGAR: { titulo: 'En el origen', corto: 'En el origen', textoHora: 'Llegada a las' },
  PACIENTE_RECOGIDO: { titulo: 'Paciente a bordo', textoHora: 'A bordo a las' },
}

/**
 * Línea de tiempo de la atención: hitos cumplidos con su hora, el siguiente paso y los que faltan. Va plegada detrás
 * de "Ver detalles": mientras se conduce, el centro de la pantalla es para el hito que toca marcar.
 */
export function HitosAtencion({ atencion }: { atencion: Atencion }) {
  const { hitos, actual } = hitosDe(atencion)

  return (
    <YStack>
      {hitos.map((hito, indice) => {
        const cumplido = indice <= actual
        const siguiente = indice === actual + 1
        const ultimo = indice === hitos.length - 1
        const hora = hito.hora(atencion)

        return (
          <XStack key={hito.estado} gap={14}>
            <YStack items="center">
              {cumplido ? (
                <YStack width={28} height={28} rounded={999} bg="$disponible" items="center" justify="center">
                  <Feather name="check" size={16} color="#FFFFFF" />
                </YStack>
              ) : (
                <YStack
                  width={28}
                  height={28}
                  rounded={999}
                  borderWidth={siguiente ? 3 : 2}
                  borderColor={siguiente ? '$primario' : '$bordeFuerte'}
                  bg="$superficie"
                />
              )}
              {ultimo ? null : <YStack width={2} flex={1} minH={22} bg={indice < actual ? '$disponible' : '$borde'} />}
            </YStack>

            <YStack flex={1} pt={3} pb={ultimo ? 0 : 12} gap={2}>
              <Text
                color={cumplido || siguiente ? '$texto' : '$textoSecundario'}
                fontSize={15}
                fontWeight={cumplido || siguiente ? '600' : '400'}
              >
                {hito.titulo}
              </Text>
              {cumplido && hora ? (
                <Text color="$textoSecundario" fontSize={14}>
                  {`${hito.textoHora} ${horaCorta(hora)}`}
                </Text>
              ) : siguiente ? (
                <Text color="$primarioPresionado" fontSize={14}>
                  Siguiente paso
                </Text>
              ) : null}
            </YStack>
          </XStack>
        )
      })}
    </YStack>
  )
}

function hitosDe(atencion: Atencion) {
  const base = atencion.estado === 'SIN_TRASLADO' ? HITOS_SIN_TRASLADO : HITOS_TRASLADO
  const hitos = atencion.traslado ? base.map((hito) => ({ ...hito, ...EN_UN_TRASLADO[hito.estado] })) : base
  return { hitos, actual: hitos.findIndex((hito) => hito.estado === atencion.estado) }
}

/**
 * Los mismos hitos en una fila, para tenerlos a la vista sin plegar nada: cumplidos en verde con su hora, el siguiente
 * marcado en rojo y los que faltan en gris.
 */
export function HitosEnLinea({ atencion }: { atencion: Atencion }) {
  const { hitos, actual } = hitosDe(atencion)

  return (
    <XStack gap={4} role="list" aria-label="Hitos de la atención">
      {hitos.map((hito, indice) => {
        const cumplido = indice <= actual
        const siguiente = indice === actual + 1
        const hora = hito.hora(atencion)
        return (
          <YStack key={hito.estado} flex={1} items="center" gap={4} role="listitem">
            {cumplido ? (
              <YStack width={28} height={28} rounded={999} bg="$disponible" items="center" justify="center">
                <Feather name="check" size={15} color="#FFFFFF" />
              </YStack>
            ) : (
              <YStack
                width={28}
                height={28}
                rounded={999}
                borderWidth={siguiente ? 3 : 2}
                borderColor={siguiente ? '$primario' : '$bordeFuerte'}
                bg={siguiente ? '$primarioTinte' : '$superficie'}
              />
            )}
            <Text
              color={siguiente ? '$primarioPresionado' : cumplido ? '$texto' : '$textoSecundario'}
              fontSize={13}
              lineHeight={17}
              fontWeight={cumplido || siguiente ? '600' : '400'}
              text="center"
              numberOfLines={1}
            >
              {hito.corto}
            </Text>
            <Text color="$textoSecundario" fontSize={12} lineHeight={15}>
              {cumplido && hora ? horaCorta(hora) : siguiente ? 'ahora' : ' '}
            </Text>
          </YStack>
        )
      })}
    </XStack>
  )
}

/**
 * P7: los hitos como una barra fina con su hora, para la hoja bajo el mapa, donde el alto vale más que en el lugar.
 * Lo hecho en verde, lo que está en marcha en ámbar y lo que falta en gris.
 */
/** Cómo se dice el hito mientras se va hacia él. */
const EN_MARCHA: Partial<Record<EstadoAtencion, string>> = {
  EN_EL_LUGAR: 'Al lugar',
  EN_HOSPITAL: 'Al destino',
  PACIENTE_ENTREGADO: 'Entregando',
}

export function BarraDeHitos({ atencion }: { atencion: Atencion }) {
  const { hitos, actual } = hitosDe(atencion)
  // El primer hito (salir) ya no aporta nada a esta altura del viaje.
  const visibles = hitos.slice(1)

  return (
    <XStack gap={6} role="list" aria-label="Hitos de la atención">
      {visibles.map((hito, indice) => {
        const posicion = indice + 1
        const cumplido = posicion <= actual
        const enMarcha = posicion === actual + 1
        const hora = hito.hora(atencion)
        const texto = cumplido && hora ? `${hito.corto} ${horaCorta(hora)}` : enMarcha ? (EN_MARCHA[hito.estado] ?? hito.corto) : hito.corto
        return (
          <YStack key={hito.estado} flex={1} gap={6} role="listitem">
            <YStack height={5} rounded={999} bg={cumplido ? '$disponible' : enMarcha ? '$enAtencion' : '$borde'} />
            <Text
              color={cumplido ? '$texto' : enMarcha ? '$enAtencionTexto' : '$textoSecundario'}
              fontSize={11}
              fontWeight={cumplido || enMarcha ? '600' : '400'}
              numberOfLines={1}
              adjustsFontSizeToFit
            >
              {texto}
            </Text>
          </YStack>
        )
      })}
    </XStack>
  )
}
