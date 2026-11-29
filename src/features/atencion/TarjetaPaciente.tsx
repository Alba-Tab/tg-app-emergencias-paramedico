import { useForm } from '@tanstack/react-form'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Button, Input, Label, Spinner, Text, XStack, YStack, useToastController } from 'tamagui'

import { mensajeDeError } from '@/shared/api/cliente'
import { MensajeDeCampo, textoDeErrores } from '@/shared/ui/MensajeDeCampo'

import type { Atencion } from './api'
import { esquemaPaciente } from './PantallaPaciente'
import { actualizarPacienteMutation } from './queries'

type Props = {
  paramedicoId: number
  atencion: Atencion
}

/**
 * P6: nombre y documento del paciente ahí mismo, en el lugar, sin salir de la atención (PB-05 R3 y CA-08). Son
 * opcionales, nunca bloquean un hito y se corrigen hasta el cierre; más adelante se editan en su pantalla.
 */
export function TarjetaPaciente({ paramedicoId, atencion }: Props) {
  const queryClient = useQueryClient()
  const toast = useToastController()
  const guardar = useMutation(actualizarPacienteMutation(queryClient))

  const form = useForm({
    defaultValues: {
      nombrePaciente: atencion.nombrePaciente ?? '',
      documentoPaciente: atencion.documentoPaciente ?? '',
    },
    validators: { onSubmit: esquemaPaciente },
    onSubmit: async ({ value }) => {
      const { nombrePaciente, documentoPaciente } = esquemaPaciente.parse(value)
      try {
        await guardar.mutateAsync({
          paramedicoId,
          atencionId: atencion.id,
          datos: {
            nombrePaciente: nombrePaciente || undefined,
            documentoPaciente: documentoPaciente || undefined,
          },
        })
        toast.show('Datos del paciente guardados')
      } catch (error) {
        toast.show('No se pudieron guardar los datos', { message: mensajeDeError(error) })
      }
    },
  })

  return (
    <YStack gap={12} p={16} rounded={16} borderWidth={1} borderColor="$borde" bg="$superficie">
      <XStack items="baseline" justify="space-between" gap={8}>
        <Text color="$texto" fontSize={18} fontWeight="600">
          Paciente
        </Text>
        <Text color="$textoSecundario" fontSize={13} fontWeight="500">
          Opcional · editable hasta el cierre
        </Text>
      </XStack>

      <form.Field name="nombrePaciente">
        {(field) => (
          <YStack gap={6}>
            <Label htmlFor="nombrePacienteEnLinea" color="$texto" fontSize={14} lineHeight={20} fontWeight="500">
              Nombre y apellido
            </Label>
            <Input
              id="nombrePacienteEnLinea"
              height={52}
              rounded={12}
              fontSize={17}
              bg="$superficie"
              borderColor={field.state.meta.isValid ? '$bordeFuerte' : '$primario'}
              value={field.state.value}
              onChangeText={field.handleChange}
              onBlur={field.handleBlur}
              placeholder="Ej.: Juan Pérez"
              placeholderTextColor="$textoTenue"
              autoCapitalize="words"
            />
            <MensajeDeCampo texto={textoDeErrores(field.state.meta.errors)} />
          </YStack>
        )}
      </form.Field>

      <form.Field name="documentoPaciente">
        {(field) => (
          <YStack gap={6}>
            <Label htmlFor="documentoPacienteEnLinea" color="$texto" fontSize={14} lineHeight={20} fontWeight="500">
              Carnet de identidad
            </Label>
            <Input
              id="documentoPacienteEnLinea"
              height={52}
              rounded={12}
              fontSize={17}
              bg="$superficie"
              borderColor={field.state.meta.isValid ? '$bordeFuerte' : '$primario'}
              value={field.state.value}
              onChangeText={field.handleChange}
              onBlur={field.handleBlur}
              placeholder="Ej.: 1234567"
              placeholderTextColor="$textoTenue"
              autoCapitalize="characters"
            />
            <MensajeDeCampo texto={textoDeErrores(field.state.meta.errors)} />
          </YStack>
        )}
      </form.Field>

      <form.Subscribe selector={(estado) => [estado.isSubmitting] as const}>
        {([enviando]) => (
          <Button
            height={50}
            rounded={12}
            bg="$superficie"
            borderColor="$bordeFuerte"
            disabled={enviando}
            icon={enviando ? <Spinner color="$texto" /> : undefined}
            onPress={() => form.handleSubmit().catch(() => {})}
          >
            <Button.Text color="$texto" fontSize={16} fontWeight="600">
              Guardar datos
            </Button.Text>
          </Button>
        )}
      </form.Subscribe>
    </YStack>
  )
}
