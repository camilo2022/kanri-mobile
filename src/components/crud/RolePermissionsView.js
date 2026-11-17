import { useEffect, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { useRouter } from "expo-router";
import api, { toApiError } from "../../api/api";
import { usePageAction } from "../../context/ChromeContext";
import { useToast } from "../../context/ToastContext";
import { useStyles } from "../../theme/ThemeContext";
import { font } from "../../theme/fonts";
import Button from "../Button";
import FilterChips from "../FilterChips";
import PageCard from "../PageCard";
import SearchInput from "../SearchInput";
import Spinner from "../Spinner";
import { NAV_SPACE } from '../../theme/layout'

const SORTS = [
  { column: "name", label: "Nombre" },
  { column: "title", label: "Título" },
  { column: "description", label: "Descripción" },
];

/**
 * "Visualizar" un rol: sus datos y los permisos que contiene, en solo lectura (la web no asigna permisos desde aquí:
 * cada permiso pertenece a un rol al crearlo). GET /authorization/roles/find/{id} y
 * GET /authorization/permissions/all?role_id={id}.
 */
const makeStyles = (t) => ({
  scroll: { padding: 16, paddingBottom: 40 + NAV_SPACE },
  label: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
    marginTop: 8,
  },
  value: { fontFamily: font.interSemi, fontSize: 14, color: t.textEmphasis },
  search: { marginBottom: 12 },
  perm: { paddingVertical: 10, borderTopWidth: 1, borderTopColor: t.border },
  permTitle: {
    fontFamily: font.interSemi,
    fontSize: 14,
    color: t.textEmphasis,
  },
  permName: {
    fontFamily: font.inter,
    fontSize: 12,
    color: t.textMuted,
    marginTop: 2,
  },
  muted: { fontFamily: font.inter, fontSize: 14, color: t.textMuted },
  center: { alignItems: "center", paddingVertical: 36 },
  back: { marginTop: 16 },
});

const RolePermissionsView = ({ id }) => {
  const styles = useStyles(makeStyles);
  const router = useRouter();
  const toast = useToast();
  const [role, setRole] = useState(null);
  const [permissions, setPermissions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState({ column: "id", dir: "asc" });

  usePageAction("Visualizar Rol");

  // Rol: una sola vez
  useEffect(() => {
    let active = true;
    api
      .get(`/authorization/roles/find/${id}`)
      .then((response) => active && setRole(response.data?.data?.role ?? null))
      .catch((error) => {
        if (!active) return;
        toast.error(
          toApiError(error)?.error?.message ?? "No se pudo cargar el rol",
        );
        router.back();
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  // Permisos del rol: se vuelven a pedir al buscar o cambiar el orden (como el buscador de la tabla de la web)
  useEffect(() => {
    let active = true;
    api
      .get("/authorization/permissions/all", {
        params: {
          role_id: id,
          search: query || undefined,
          column: sort.column,
          dir: sort.dir,
        },
      })
      .then(
        (response) =>
          active && setPermissions(response.data?.data?.permissions ?? []),
      )
      .catch(
        (error) =>
          active &&
          toast.error(
            toApiError(error)?.error?.message ??
              "No se pudieron cargar los permisos",
          ),
      )
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, query, sort]);

  return (
    <ScrollView contentContainerStyle={styles.scroll}>
      {loading ? (
        <View style={styles.center}>
          <Spinner screen />
        </View>
      ) : (
        <PageCard title="Visualizar Rol">
          <>
            <Text style={styles.label}>Nombre</Text>
            <Text style={styles.value}>{role?.name}</Text>
            <Text style={styles.label}>Título</Text>
            <Text style={styles.value}>{role?.title}</Text>
            <Text style={styles.label}>Descripción</Text>
            <Text style={styles.value}>{role?.description || "—"}</Text>
          </>
        </PageCard>
      )}

      {!loading ? (
        <PageCard title={`Permisos (${permissions.length})`}>
          <View style={styles.search}>
            <SearchInput placeholder="Buscar permiso..." onSearch={setQuery} compact />
          </View>
          {permissions.length === 0 ? (
            <Text style={styles.muted}>
              {query
                ? "No hay datos para mostrar"
                : "No hay permisos para este rol"}
            </Text>
          ) : (
            permissions.map((permission) => (
              <View key={permission.id} style={styles.perm}>
                <Text style={styles.permTitle}>
                  {permission.title ?? permission.name}
                </Text>
                <Text style={styles.permName}>{permission.name}</Text>
                {permission.description ? (
                  <Text style={styles.muted}>{permission.description}</Text>
                ) : null}
              </View>
            ))
          )}
          <Button
            variant="back"
            icon="arrow-left-circle"
            title="Volver"
            style={styles.back}
            onPress={() => router.back()}
          />
        </PageCard>
      ) : null}
    </ScrollView>
  );
};

export default RolePermissionsView;
