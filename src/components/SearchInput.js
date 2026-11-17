import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Feather from "@expo/vector-icons/Feather";
import { useStyles, useTheme } from "../theme/ThemeContext";
import { font } from "../theme/fonts";
import { radius, size } from "../theme/layout";

/**
 * Buscador del listado (campo redondeado con relleno suave, como el de las apps de referencia). Igual que la web,
 * espera 500 ms después de escribir antes de pedir los datos.
 */
const makeStyles = (t) => ({
  box: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: t.surface,
    borderWidth: 1.5,
    borderColor: t.border,
    borderRadius: radius.button,
    paddingHorizontal: 14,
    minHeight: size.input,
    gap: 10,
  },
  focused: { borderColor: t.focus },
  // Versión baja para pantallas con poco espacio (p. ej. la vista de permisos de un rol)
  boxCompact: { minHeight: 40, paddingHorizontal: 12, gap: 8 },
  // minWidth 0: en el navegador un campo de texto no se encoge por debajo de su ancho natural y empujaba la X detrás del botón de al lado
  input: {
    flex: 1,
    minWidth: 0,
    fontFamily: font.inter,
    fontSize: 15,
    color: t.textEmphasis,
    paddingVertical: 10,
  },
  clear: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: t.tertiaryBg,
  },
});

const SearchInput = ({ placeholder = "Buscar...", onSearch, delay = 500, compact = false }) => {
  const styles = useStyles(makeStyles);
  const { theme } = useTheme();
  const [value, setValue] = useState("");
  const [focused, setFocused] = useState(false);
  const first = useRef(true);
  const callback = useRef(onSearch);
  useEffect(() => {
    callback.current = onSearch;
  });

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const timer = setTimeout(() => callback.current?.(value.trim()), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return (
    <View style={[styles.box, compact && styles.boxCompact, focused && styles.focused]}>
      <Feather
        name="search"
        size={compact ? 16 : 18}
        color={focused ? theme.focus : theme.gray500}
      />
      <TextInput
        value={value}
        onChangeText={(text) => setValue(text.toUpperCase())}
        placeholder={placeholder}
        placeholderTextColor={theme.gray400}
        style={[styles.input, compact && { fontSize: 14, paddingVertical: 6 }]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        returnKeyType="search"
        autoCorrect={false}
        autoCapitalize="characters"
      />
      {value ? (
        <Pressable
          onPress={() => setValue("")}
          hitSlop={10}
          accessibilityLabel="Limpiar búsqueda"
          style={styles.clear}
        >
          <Feather name="x" size={15} color={theme.gray600} />
        </Pressable>
      ) : null}
    </View>
  );
};

export default SearchInput;
