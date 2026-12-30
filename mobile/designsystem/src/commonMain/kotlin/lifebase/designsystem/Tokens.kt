// Generated from design/tokens.json by `npm --prefix web run tokens:generate`. Do not edit.
package lifebase.designsystem

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** A fill with its text, and a soft background with coloured text. */
@Immutable
data class ColorSet(
    val color: Color,
    val onColor: Color,
    val container: Color,
    val onContainer: Color,
)

/** A soft background with its coloured text. */
@Immutable
data class ToneColors(val container: Color, val onContainer: Color)

/** Colours of the drawings. */
@Immutable
data class ArtColors(
    val primary: Color,
    val leaf: Color,
    val star: Color,
)

/** Colours a member can give a watchlist label, named by the API's colour codes. */
@Immutable
data class LabelColors(
    val gray: ToneColors,
    val red: ToneColors,
    val orange: ToneColors,
    val yellow: ToneColors,
    val green: ToneColors,
    val teal: ToneColors,
    val blue: ToneColors,
    val purple: ToneColors,
    val pink: ToneColors,
)

/** Colours beyond Material's ColorScheme. `rating[0]` is rating 1. */
@Immutable
data class LifeBaseColors(
    val focus: Color,
    val watchlist: ColorSet,
    val workouts: ColorSet,
    val health: ColorSet,
    val expenses: ColorSet,
    val storage: ColorSet,
    val personal: ColorSet,
    val rating: List<ColorSet>,
    val art: ArtColors,
    val label: LabelColors,
)

val LightColorScheme: ColorScheme = lightColorScheme(
    primary = Color(0xFFA1E645),
    onPrimary = Color(0xFF112000),
    primaryContainer = Color(0xFFE6F7D7),
    onPrimaryContainer = Color(0xFF44670D),
    background = Color(0xFFF7F8F9),
    onBackground = Color(0xFF101114),
    surface = Color(0xFFF7F8F9),
    onSurface = Color(0xFF101114),
    surfaceVariant = Color(0xFFE6E8EC),
    onSurfaceVariant = Color(0xFF4D525C),
    surfaceContainer = Color(0xFFFFFFFF),
    surfaceContainerHigh = Color(0xFFE6E8EC),
    inverseSurface = Color(0xFF22242B),
    inverseOnSurface = Color(0xFFF4F4F6),
    outline = Color(0xFF787D87),
    outlineVariant = Color(0xFFDADDE3),
    error = Color(0xFF8E1B12),
    onError = Color(0xFFFFFFFF),
    errorContainer = Color(0xFFFFE4E0),
    onErrorContainer = Color(0xFF7A140C),
    scrim = Color(0xFF000000),
    secondary = Color(0xFFA1E645),
    onSecondary = Color(0xFF112000),
    secondaryContainer = Color(0xFFE6F7D7),
    onSecondaryContainer = Color(0xFF44670D),
    tertiary = Color(0xFFA1E645),
    onTertiary = Color(0xFF112000),
    tertiaryContainer = Color(0xFFE6F7D7),
    onTertiaryContainer = Color(0xFF44670D),
    inversePrimary = Color(0xFF44670D),
    surfaceTint = Color(0xFFF7F8F9),
    surfaceBright = Color(0xFFFFFFFF),
    surfaceDim = Color(0xFFF7F8F9),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFFFFFFF),
    surfaceContainerHighest = Color(0xFFE6E8EC),
)

val LightLifeBaseColors: LifeBaseColors = LifeBaseColors(
    focus = Color(0xFF44670D),
    watchlist = ColorSet(color = Color(0xFFB71520), onColor = Color(0xFFFFFFFF), container = Color(0xFFFFEBE8), onContainer = Color(0xFFB32322)),
    workouts = ColorSet(color = Color(0xFF1F4FFF), onColor = Color(0xFFFFFFFF), container = Color(0xFFE1E8FF), onContainer = Color(0xFF1A43D9)),
    health = ColorSet(color = Color(0xFF14BBC2), onColor = Color(0xFF002021), container = Color(0xFFCEFAFC), onContainer = Color(0xFF00686C)),
    expenses = ColorSet(color = Color(0xFF7A35C9), onColor = Color(0xFFFFFFFF), container = Color(0xFFF1E6FF), onContainer = Color(0xFF6A2BB3)),
    storage = ColorSet(color = Color(0xFFB04A00), onColor = Color(0xFFFFFFFF), container = Color(0xFFFFECE0), onContainer = Color(0xFF8F3D00)),
    personal = ColorSet(color = Color(0xFF0B8249), onColor = Color(0xFFFFFFFF), container = Color(0xFFCDF0DC), onContainer = Color(0xFF06603A)),
    rating = listOf(
        ColorSet(color = Color(0xFF6B6F78), onColor = Color(0xFFFFFFFF), container = Color(0xFFECEDF0), onContainer = Color(0xFF565A63)),
        ColorSet(color = Color(0xFF776970), onColor = Color(0xFFFFFFFF), container = Color(0xFFEFE8EA), onContainer = Color(0xFF5E555B)),
        ColorSet(color = Color(0xFF816367), onColor = Color(0xFFFFFFFF), container = Color(0xFFF1E4E5), onContainer = Color(0xFF664F54)),
        ColorSet(color = Color(0xFF8A5D5E), onColor = Color(0xFFFFFFFF), container = Color(0xFFF3DFDF), onContainer = Color(0xFF6C494C)),
        ColorSet(color = Color(0xFF935655), onColor = Color(0xFFFFFFFF), container = Color(0xFFF6DBDA), onContainer = Color(0xFF724344)),
        ColorSet(color = Color(0xFF9B4E4C), onColor = Color(0xFFFFFFFF), container = Color(0xFFF8D6D4), onContainer = Color(0xFF783C3C)),
        ColorSet(color = Color(0xFFA34443), onColor = Color(0xFFFFFFFF), container = Color(0xFFFAD1CF), onContainer = Color(0xFF7D3434)),
        ColorSet(color = Color(0xFFAA3938), onColor = Color(0xFFFFFFFF), container = Color(0xFFFCCDC9), onContainer = Color(0xFF822B2B)),
        ColorSet(color = Color(0xFFB12B2D), onColor = Color(0xFFFFFFFF), container = Color(0xFFFDC8C4), onContainer = Color(0xFF861F21)),
        ColorSet(color = Color(0xFFB71520), onColor = Color(0xFFFFFFFF), container = Color(0xFFFFC3BE), onContainer = Color(0xFF8A0C16)),
    ),
    art = ArtColors(
        primary = Color(0xFFA1E645),
        leaf = Color(0xFF6FB024),
        star = Color(0xFFE09A00),
    ),
    label = LabelColors(
        gray = ToneColors(container = Color(0xFFEEF0F4), onContainer = Color(0xFF575B62)),
        red = ToneColors(container = Color(0xFFFFEBE9), onContainer = Color(0xFF923A37)),
        orange = ToneColors(container = Color(0xFFFFECE0), onContainer = Color(0xFF8B4500)),
        yellow = ToneColors(container = Color(0xFFFBF0D1), onContainer = Color(0xFF705700)),
        green = ToneColors(container = Color(0xFFDEF9DE), onContainer = Color(0xFF256C2C)),
        teal = ToneColors(container = Color(0xFFD1F9F9), onContainer = Color(0xFF006969)),
        blue = ToneColors(container = Color(0xFFE8F1FF), onContainer = Color(0xFF30599D)),
        purple = ToneColors(container = Color(0xFFF4ECFF), onContainer = Color(0xFF6B4690)),
        pink = ToneColors(container = Color(0xFFFFE9F3), onContainer = Color(0xFF8A3A64)),
    ),
)

val DarkColorScheme: ColorScheme = darkColorScheme(
    primary = Color(0xFFABF051),
    onPrimary = Color(0xFF0D1B00),
    primaryContainer = Color(0xFF253317),
    onPrimaryContainer = Color(0xFFB7E18C),
    background = Color(0xFF0E0F12),
    onBackground = Color(0xFFF4F4F6),
    surface = Color(0xFF0E0F12),
    onSurface = Color(0xFFF4F4F6),
    surfaceVariant = Color(0xFF22242B),
    onSurfaceVariant = Color(0xFFA6AAB4),
    surfaceContainer = Color(0xFF18191E),
    surfaceContainerHigh = Color(0xFF22242B),
    inverseSurface = Color(0xFFE6E8EC),
    inverseOnSurface = Color(0xFF101114),
    outline = Color(0xFF6E737D),
    outlineVariant = Color(0xFF2B2E36),
    error = Color(0xFFFFB4AB),
    onError = Color(0xFF690005),
    errorContainer = Color(0xFF4A1210),
    onErrorContainer = Color(0xFFFFDAD6),
    scrim = Color(0xFF000000),
    secondary = Color(0xFFABF051),
    onSecondary = Color(0xFF0D1B00),
    secondaryContainer = Color(0xFF253317),
    onSecondaryContainer = Color(0xFFB7E18C),
    tertiary = Color(0xFFABF051),
    onTertiary = Color(0xFF0D1B00),
    tertiaryContainer = Color(0xFF253317),
    onTertiaryContainer = Color(0xFFB7E18C),
    inversePrimary = Color(0xFFB7E18C),
    surfaceTint = Color(0xFF0E0F12),
    surfaceBright = Color(0xFF18191E),
    surfaceDim = Color(0xFF0E0F12),
    surfaceContainerLowest = Color(0xFF18191E),
    surfaceContainerLow = Color(0xFF18191E),
    surfaceContainerHighest = Color(0xFF22242B),
)

val DarkLifeBaseColors: LifeBaseColors = LifeBaseColors(
    focus = Color(0xFFABF051),
    watchlist = ColorSet(color = Color(0xFFA3131C), onColor = Color(0xFFFFFFFF), container = Color(0xFF4B1E1A), onContainer = Color(0xFFFF9A90)),
    workouts = ColorSet(color = Color(0xFF5577FF), onColor = Color(0xFF050A24), container = Color(0xFF1A2147), onContainer = Color(0xFF93A9FF)),
    health = ColorSet(color = Color(0xFF4ECCD3), onColor = Color(0xFF001B1C), container = Color(0xFF023538), onContainer = Color(0xFF5CE9F0)),
    expenses = ColorSet(color = Color(0xFF8A4AD6), onColor = Color(0xFFFFFFFF), container = Color(0xFF2F1D47), onContainer = Color(0xFFD0ABFF)),
    storage = ColorSet(color = Color(0xFFB85410), onColor = Color(0xFFFFFFFF), container = Color(0xFF42210A), onContainer = Color(0xFFFFB37A)),
    personal = ColorSet(color = Color(0xFF0B8249), onColor = Color(0xFFFFFFFF), container = Color(0xFF08301F), onContainer = Color(0xFF6FDDA8)),
    rating = listOf(
        ColorSet(color = Color(0xFF70747E), onColor = Color(0xFFFFFFFF), container = Color(0xFF2A2D33), onContainer = Color(0xFFC3C6CE)),
        ColorSet(color = Color(0xFF7F7077), onColor = Color(0xFFFFFFFF), container = Color(0xFF312C31), onContainer = Color(0xFFCAC6CC)),
        ColorSet(color = Color(0xFF8C6C71), onColor = Color(0xFFFFFFFF), container = Color(0xFF382B2F), onContainer = Color(0xFFD1C6CB)),
        ColorSet(color = Color(0xFF98676A), onColor = Color(0xFFFFFFFF), container = Color(0xFF3E2A2D), onContainer = Color(0xFFD8C6C9)),
        ColorSet(color = Color(0xFFA46162), onColor = Color(0xFFFFFFFF), container = Color(0xFF44282B), onContainer = Color(0xFFDFC6C8)),
        ColorSet(color = Color(0xFFAF5A5B), onColor = Color(0xFFFFFFFF), container = Color(0xFF4A2628), onContainer = Color(0xFFE5C5C6)),
        ColorSet(color = Color(0xFFBA5353), onColor = Color(0xFFFFFFFF), container = Color(0xFF502426), onContainer = Color(0xFFECC5C4)),
        ColorSet(color = Color(0xFFC54A4B), onColor = Color(0xFFFFFFFF), container = Color(0xFF562124), onContainer = Color(0xFFF2C5C3)),
        ColorSet(color = Color(0xFFCF3E42), onColor = Color(0xFFFFFFFF), container = Color(0xFF5B1E21), onContainer = Color(0xFFF9C4C1)),
        ColorSet(color = Color(0xFFD92F38), onColor = Color(0xFFFFFFFF), container = Color(0xFF611A1E), onContainer = Color(0xFFFFC4BF)),
    ),
    art = ArtColors(
        primary = Color(0xFF7DAE40),
        leaf = Color(0xFFB4E079),
        star = Color(0xFFEDC461),
    ),
    label = LabelColors(
        gray = ToneColors(container = Color(0xFF2B2E32), onContainer = Color(0xFFCCD1D9)),
        red = ToneColors(container = Color(0xFF442321), onContainer = Color(0xFFFFBEB8)),
        orange = ToneColors(container = Color(0xFF412714), onContainer = Color(0xFFFFC299)),
        yellow = ToneColors(container = Color(0xFF372D10), onContainer = Color(0xFFEDCE79)),
        green = ToneColors(container = Color(0xFF1D341E), onContainer = Color(0xFF9EE6A0)),
        teal = ToneColors(container = Color(0xFF093535), onContainer = Color(0xFF6DE8E7)),
        blue = ToneColors(container = Color(0xFF1F2E47), onContainer = Color(0xFFB7D2FF)),
        purple = ToneColors(container = Color(0xFF342742), onContainer = Color(0xFFDEC3FF)),
        pink = ToneColors(container = Color(0xFF412331), onContainer = Color(0xFFFFB9D9)),
    ),
)

object LifeBaseRadius {
    val Element = 4.dp
    val Row = 5.dp
    val Card = 6.dp
}

/** Font families and weights; the font files are bundled with each app. */
object LifeBaseFonts {
    const val HEADING_FAMILY = "Unbounded"
    const val HEADING_WEIGHT = 700
    const val BODY_FAMILY = "Golos Text"
    const val BODY_WEIGHT = 400
}

object LifeBaseMotion {
    const val PRESS_MILLIS = 120
    const val FAST_MILLIS = 180
    const val BASE_MILLIS = 280
    const val SHEET_MILLIS = 400
    const val DRAW_MILLIS = 380
    const val APPEAR_MILLIS = 440
    const val SCENE_MILLIS = 900
    val EaseOut = CubicBezierEasing(0.33f, 1.0f, 0.68f, 1.0f)
    val EaseDraw = CubicBezierEasing(0.65f, 0.0f, 0.35f, 1.0f)
    val EaseSheet = CubicBezierEasing(0.32f, 0.72f, 0.0f, 1.0f)
}
