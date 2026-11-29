import Feather from '@expo/vector-icons/Feather'
import { useQuery } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useState } from 'react'
import { ScrollView } from 'react-native'
import { useSafeAreaInsets } from 'react-native-safe-area-context'
import { Button, Paragraph, Text, XStack, YStack, useTheme } from 'tamagui'

import { SeccionEvidencias } from '@/features/evidencias/SeccionEvidencias'
import { useIncidentesAbiertos } from '@/features/incidentes/incidentesAbiertos'
import { SeccionResumen } from '@/features/resumen/SeccionResumen'
import { paramedicoGuardadoQuery } from '@/features/servicio/queries'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'
import { PantallaDeEstado } from '@/shared/ui/PantallaDeEstado'

import { incidenteDeLaAtencion, type Atencion } from './api'
import { HitosAtencion } from './HitosAtencion'
import { PanelDeTraslado } from './PanelDeTraslado'
import { atencionActivaQuery } from './queries'

type Pestana = 'resumen' | 'evidencias'

function volver() {
  if (router.canGoBack()) {
    router.back()
  } else {
    router.replace('/')
  }
}

/**
 * Todo lo que se sabe de la atención en curso, fuera de la hoja de abajo para que el mapa no se achique: en una
 * emergencia, el resumen de la IA y las evidencias en pestañas; en un traslado, su ficha y sus hitos.
 */
export function PantallaDetalle() {
  const paramedico = useQuery(paramedicoGuardadoQuery()).data
  const atencion = useQuery({ ...atencionActivaQuery(paramedico?.id ?? 0), enabled: paramedico != null })

  if (atencion.isPending) {
    return <PantallaDeEstado cargando />
  }
  if (!atencion.data) {
    return (
      <PantallaDeEstado titulo="No tienes una atención en curso" descripcion="El detalle se ve mientras atiendes.">
        <BotonPrincipal onPress={volver}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Volver
          </Button.Text>
        </BotonPrincipal>
      </PantallaDeEstado>
    )
  }
  return <Detalle atencion={atencion.data} />
}

function Detalle({ atencion }: { atencion: Atencion }) {
  const margenes = useSafeAreaInsets()
  const tema = useTheme()
  const { incidentes } = useIncidentesAbiertos()
  const [pestana, setPestana] = useState<Pestana>('resumen')
  const incidente = incidentes.find((abierto) => abierto.id === atencion.incidenteId) ?? incidenteDeLaAtencion(atencion)
  const descripciones = incidente?.descripciones ?? []
  const incidenteId = atencion.traslado ? null : atencion.incidenteId

  return (
    <YStack flex={1} bg="$fondo" pt={margenes.top}>
      <XStack items="center" gap={12} px={16} py={12} bg="$superficie">
        <Button
          width={44}
          height={44}
          p={0}
          rounded={12}
          borderWidth={1}
          borderColor="$borde"
          bg="$superficie"
          aria-label="Volver"
          onPress={volver}
        >
          <Feather name="chevron-left" size={22} color={tema.texto?.val} />
        </Button>
        <YStack flex={1} minW={0}>
          <Text color="$texto" fontSize={17} fontWeight="600" numberOfLines={1}>
            {atencion.traslado ? 'Detalle del traslado' : 'Detalle de la emergencia'}
          </Text>
          <Text color="$textoSecundario" fontSize={13} fontFamily="$mono">
            {atencion.placa}
          </Text>
        </YStack>
      </XStack>

      {incidenteId === null ? null : (
        <XStack px={8} bg="$superficie" borderBottomWidth={1} borderColor="$borde" role="tablist">
          {(
            [
              ['resumen', 'Resumen IA'],
              ['evidencias', 'Evidencias'],
            ] as const
          ).map(([valor, texto]) => {
            const elegida = pestana === valor
            return (
              <Button
                key={valor}
                unstyled
                flex={1}
                height={48}
                items="center"
                justify="center"
                borderBottomWidth={3}
                borderColor={elegida ? '$primario' : 'transparent'}
                role="tab"
                aria-selected={elegida}
                onPress={() => setPestana(valor)}
              >
                <Text color={elegida ? '$primarioPresionado' : '$textoSecundario'} fontSize={15} fontWeight="600">
                  {texto}
                </Text>
              </Button>
            )
          })}
        </XStack>
      )}

      <ScrollView contentContainerStyle={{ gap: 14, padding: 16, paddingBottom: margenes.bottom + 24 }}>
        {incidenteId === null ? (
          <>
            {atencion.traslado ? <PanelDeTraslado traslado={atencion.traslado} /> : null}
            <Tarjeta titulo="Cómo va">
              <HitosAtencion atencion={atencion} />
            </Tarjeta>
          </>
        ) : pestana === 'resumen' ? (
          <>
            <SeccionResumen incidenteId={incidenteId} />
            <Tarjeta titulo="Cómo va">
              <HitosAtencion atencion={atencion} />
            </Tarjeta>
          </>
        ) : (
          <>
            {/* PB-03 R2: todas las descripciones, no solo la primera; pueden haber avisado varias personas. */}
            <Tarjeta titulo="Al pedir ayuda">
              {descripciones.length === 0 ? (
                <Paragraph color="$textoSecundario" fontSize={15} lineHeight={22}>
                  Todavía no dijeron qué pasó.
                </Paragraph>
              ) : (
                descripciones.map((descripcion, indice) => (
                  <Paragraph key={indice} color="$texto" fontSize={15} lineHeight={22} px={12} py={10} rounded={10} bg="$fondo">
                    {descripcion}
                  </Paragraph>
                ))
              )}
            </Tarjeta>
            <SeccionEvidencias incidenteId={incidenteId} />
          </>
        )}
      </ScrollView>
    </YStack>
  )
}

function Tarjeta({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <YStack gap={10} p={14} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
      <Text color="$texto" fontSize={15} fontWeight="600">
        {titulo}
      </Text>
      {children}
    </YStack>
  )
}
