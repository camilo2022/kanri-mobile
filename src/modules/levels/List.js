import { View } from 'react-native'
import { useRouter } from 'expo-router'
import { useAuth } from '../../context/AuthContext'
import Button from '../../components/Button'
import RecordCrudList from '../../components/crud/RecordCrudList'
import LevelsService from '../../services/levels.service'
import { open } from '../../navigation/params'

/**
 * Niveles de las razones sociales (Levels.js de la web). Además del CRUD: los rangos de cada nivel y, para todos los
 * niveles, la matriz de niveles y rangos y la configuración del cálculo.
 */
const SORTS = [
  { column: 'id', label: 'ID' },
  { column: 'name', label: 'Nombre' },
  { column: 'description', label: 'Descripción' },
]

const LevelsList = () => {
  const router = useRouter()
  const { can } = useAuth()
  const canMatrix = can('levels.matrix')
  const canSettings = can('levels.settings')

  return (
    <RecordCrudList
      service={LevelsService}
      listKey="levels"
      api="/rankings/levels"
      basePath="/levels"
      perm="levels."
      title="Niveles"
      singular="Nivel"
      icon="trending-up"
      sorts={SORTS}
      header={
        canMatrix || canSettings ? (
          <View style={{ flexDirection: 'row', gap: 10, marginBottom: 12 }}>
            {canMatrix ? <Button size="sm" variant="light" icon="grid" title="Matriz" style={{ flex: 1, minHeight: 44 }} onPress={() => router.push('/levels/matrix')} /> : null}
            {canSettings ? <Button size="sm" variant="light" icon="settings" title="Cálculo" style={{ flex: 1, minHeight: 44 }} onPress={() => router.push('/levels/settings')} /> : null}
          </View>
        ) : null
      }
      detail={(level) => level.description}
      tags={(level) => [
        { label: 'Código', value: level.settings?.code },
        { label: 'Desde', value: level.settings?.units === undefined ? null : `${level.settings.units} unidades` },
        { label: 'Rangos', value: level.ranges?.length ?? 0 },
      ]}
      actions={(level, params) => [
        {
          icon: 'bar-chart-2',
          label: 'Rangos del nivel',
          disabled: !!level.deleted_at || !can('levels.find'),
          onPress: () => open(router, '/levels/ranges', params),
        },
      ]}
    />
  )
}

export default LevelsList
