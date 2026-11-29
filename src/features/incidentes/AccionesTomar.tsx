import Feather from '@expo/vector-icons/Feather'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { router } from 'expo-router'
import { useRef, useState } from 'react'
import { Button, Paragraph, Spinner, useTheme, useToastController } from 'tamagui'

import { paramedicoGuardadoQuery, servicioActualQuery } from '@/features/servicio/queries'
import { mensajeDeError } from '@/shared/api/cliente'
import { irAInicio } from '@/shared/navegacion/inicio'
import { BotonPrincipal } from '@/shared/ui/BotonPrincipal'

import { incidenteYaTomado, type IncidenteAbierto, type IncidenteYaTomado } from './api'
import { DialogoSumarse } from './DialogoSumarse'
import { volverAlMapa } from './PantallaIncidente'
import { sumarseAIncidenteMutation, tomarIncidenteMutation } from './queries'

/**
 * Solo acude una ambulancia disponible y activa, con el paramédico de turno. Estar asignado no alcanza: si el
 * compañero está trabajando la unidad figura disponible, pero el que no abrió su turno no está trabajando. Explica
 * por qué no.
 */
function motivoNoDisponible(enServicio: boolean, enTurno: boolean, estado: string | undefined) {
  if (!enServicio) {
    return 'No estás en servicio.'
  }
  if (!enTurno) {
    return 'No estás de turno.'
  }
  if (estado === 'EN_ATENCION') {
    return 'Ya tienes una atención en curso.'
  }
  if (estado === 'FUERA_DE_SERVICIO') {
    return 'Tu ambulancia está fuera de servicio.'
  }
  return null
}

/** PB-04: tomar el incidente o, si otra unidad llegó antes, decidir si sumarse. Nunca se rechaza en silencio. */
export function AccionesTomar({ incidente }: { incidente: IncidenteAbierto }) {
  const tema = useTheme()
  const queryClient = useQueryClient()
  const toast = useToastController()
  const paramedico = useQuery(paramedicoGuardadoQuery()).data
  const servicio = useQuery({ ...servicioActualQuery(paramedico?.id ?? 0), enabled: paramedico != null })
  const tomar = useMutation(tomarIncidenteMutation(queryClient))
  const sumarse = useMutation(sumarseAIncidenteMutation(queryClient))
  const [yaTomado, setYaTomado] = useState<IncidenteYaTomado | null>(null)
  // El diálogo también se cierra al sumarse: así no se confunde con desistir, que sí vuelve al mapa.
  const acudiendo = useRef(false)

  const motivo = servicio.data
    ? motivoNoDisponible(servicio.data.enServicio, servicio.data.turno !== null, servicio.data.ambulancia?.estado)
    : null
  const puedeAcudir = servicio.data !== undefined && motivo === null
  // Con una atención en curso no se acude a otra: lo que queda es volver a la suya.
  const conAtencion =
    servicio.data?.enServicio === true && servicio.data.turno !== null && servicio.data.ambulancia?.estado === 'EN_ATENCION'

  /**
   * Sin aviso: la app va directo a Inicio, donde está la atención en curso con a dónde va. No vuelve atrás: si el
   * detalle se abrió desde un push estando en Traslados o Perfil, volver lo dejaría ahí.
   */
  function alAcudir() {
    router.dismissTo('/')
  }

  /** PB-04 CA-05: desistir no registra nada y devuelve al mapa, en vez de dejarlo en el detalle. */
  function desistir() {
    setYaTomado(null)
    if (!acudiendo.current) {
      volverAlMapa()
    }
  }

  function tomarIncidente() {
    if (!paramedico) {
      return
    }
    tomar.mutate(
      { paramedicoId: paramedico.id, incidenteId: incidente.id },
      {
        onSuccess: alAcudir,
        onError: (error) => {
          const contexto = incidenteYaTomado(error)
          if (contexto) {
            setYaTomado(contexto)
            return
          }
          toast.show('No se pudo tomar el incidente', { message: mensajeDeError(error) })
        },
      },
    )
  }

  function sumarme() {
    if (!paramedico || !yaTomado) {
      return
    }
    acudiendo.current = true
    sumarse.mutate(
      { paramedicoId: paramedico.id, incidenteId: yaTomado.incidenteId },
      {
        onSuccess: () => {
          setYaTomado(null)
          alAcudir()
        },
        onError: (error) => {
          // No se sumó: si vuelve a ver el diálogo y desiste, tiene que volver al mapa (PB-04 CA-05).
          acudiendo.current = false
          setYaTomado(null)
          toast.show('No pudiste sumarte', { message: mensajeDeError(error) })
        },
      },
    )
  }

  return (
    <>
      {motivo ? (
        <Paragraph color="$textoSecundario" fontSize={14} lineHeight={20} text="center">
          {motivo}
        </Paragraph>
      ) : null}
      {conAtencion ? (
        <BotonPrincipal onPress={irAInicio}>
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            Ir a mi atención
          </Button.Text>
        </BotonPrincipal>
      ) : (
        <BotonPrincipal
          disabled={!puedeAcudir || tomar.isPending}
          opacity={!puedeAcudir || tomar.isPending ? 0.6 : 1}
          icon={
            tomar.isPending ? (
              <Spinner color="$primarioTexto" />
            ) : (
              <Feather name="navigation" size={20} color={tema.primarioTexto?.val} />
            )
          }
          onPress={tomarIncidente}
        >
          <Button.Text color="$primarioTexto" fontSize={17} fontWeight="600">
            {tomar.isPaused ? 'Esperando conexión…' : 'Voy a este incidente'}
          </Button.Text>
        </BotonPrincipal>
      )}

      <DialogoSumarse contexto={yaTomado} enviando={sumarse.isPending} onSumarse={sumarme} onDesistir={desistir} />
    </>
  )
}
