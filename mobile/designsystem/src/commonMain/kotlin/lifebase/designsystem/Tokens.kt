// Generated from design/tokens.json by `npm --prefix web run tokens:generate`. Do not edit.
package lifebase.designsystem

import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.material3.ColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Immutable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp

/** A section's colour: a fill with its text, and a soft background with coloured text. */
@Immutable
data class SectionColors(
    val color: Color,
    val onColor: Color,
    val container: Color,
    val onContainer: Color,
)

/** A soft background with its coloured text. */
@Immutable
data class ToneColors(val container: Color, val onContainer: Color)

/** Colours beyond Material's ColorScheme. `rating[0]` is rating 1. */
@Immutable
data class LifeBaseColors(
    val focus: Color,
    val watchlist: SectionColors,
    val workouts: SectionColors,
    val health: SectionColors,
    val rating: List<ToneColors>,
)

val LightColorScheme: ColorScheme = lightColorScheme(
    primary = Color(0xFFA1E645),
    onPrimary = Color(0xFF112000),
    primaryContainer = Color(0xFFE6F7D7),
    onPrimaryContainer = Color(0xFF44670D),
    background = Color(0xFFF1F2F4),
    onBackground = Color(0xFF101114),
    surface = Color(0xFFF1F2F4),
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
    surfaceTint = Color(0xFFF1F2F4),
    surfaceBright = Color(0xFFFFFFFF),
    surfaceDim = Color(0xFFF1F2F4),
    surfaceContainerLowest = Color(0xFFFFFFFF),
    surfaceContainerLow = Color(0xFFFFFFFF),
    surfaceContainerHighest = Color(0xFFE6E8EC),
)

val LightLifeBaseColors: LifeBaseColors = LifeBaseColors(
    focus = Color(0xFF44670D),
    watchlist = SectionColors(
        color = Color(0xFFBB0916),
        onColor = Color(0xFFFFFFFF),
        container = Color(0xFFFFEBE8),
        onContainer = Color(0xFFB32322),
    ),
    workouts = SectionColors(
        color = Color(0xFF1F4FFF),
        onColor = Color(0xFFFFFFFF),
        container = Color(0xFFE1E8FF),
        onContainer = Color(0xFF1A43D9),
    ),
    health = SectionColors(
        color = Color(0xFF14BBC2),
        onColor = Color(0xFF002021),
        container = Color(0xFFCEFAFC),
        onContainer = Color(0xFF00686C),
    ),
    rating = listOf(
        ToneColors(container = Color(0xFFFFE2DF), onContainer = Color(0xFF9A3130)),
        ToneColors(container = Color(0xFFFFE2D9), onContainer = Color(0xFF993612)),
        ToneColors(container = Color(0xFFFFE3D3), onContainer = Color(0xFF8E4200)),
        ToneColors(container = Color(0xFFFFE4CB), onContainer = Color(0xFF824C00)),
        ToneColors(container = Color(0xFFFFE6BF), onContainer = Color(0xFF785300)),
        ToneColors(container = Color(0xFFF8E9BC), onContainer = Color(0xFF6E5800)),
        ToneColors(container = Color(0xFFEFECBE), onContainer = Color(0xFF645D00)),
        ToneColors(container = Color(0xFFE5F0C3), onContainer = Color(0xFF556200)),
        ToneColors(container = Color(0xFFDBF3C9), onContainer = Color(0xFF3E6900)),
        ToneColors(container = Color(0xFFD1F5D1), onContainer = Color(0xFF106E20)),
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
    watchlist = SectionColors(
        color = Color(0xFFBB0916),
        onColor = Color(0xFFFFFFFF),
        container = Color(0xFF4B1E1A),
        onContainer = Color(0xFFFF9A90),
    ),
    workouts = SectionColors(
        color = Color(0xFF5577FF),
        onColor = Color(0xFF050A24),
        container = Color(0xFF1A2147),
        onContainer = Color(0xFF93A9FF),
    ),
    health = SectionColors(
        color = Color(0xFF4ECCD3),
        onColor = Color(0xFF001B1C),
        container = Color(0xFF023538),
        onContainer = Color(0xFF5CE9F0),
    ),
    rating = listOf(
        ToneColors(container = Color(0xFF4E201E), onContainer = Color(0xFFFFB5AE)),
        ToneColors(container = Color(0xFF4D2214), onContainer = Color(0xFFFFB69F)),
        ToneColors(container = Color(0xFF4B2409), onContainer = Color(0xFFFFB88E)),
        ToneColors(container = Color(0xFF482700), onContainer = Color(0xFFFFBB76)),
        ToneColors(container = Color(0xFF422B00), onContainer = Color(0xFFFCBE54)),
        ToneColors(container = Color(0xFF3C2F00), onContainer = Color(0xFFECC751)),
        ToneColors(container = Color(0xFF363200), onContainer = Color(0xFFD8CF58)),
        ToneColors(container = Color(0xFF2D3502), onContainer = Color(0xFFC2D767)),
        ToneColors(container = Color(0xFF23370E), onContainer = Color(0xFFA9DD7A)),
        ToneColors(container = Color(0xFF163918), onContainer = Color(0xFF8DE390)),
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
    const val PRESS_MILLIS = 110
    const val FAST_MILLIS = 150
    const val BASE_MILLIS = 220
    const val SHEET_MILLIS = 320
    val EaseOut = CubicBezierEasing(0.16f, 1.0f, 0.3f, 1.0f)
    val EaseSheet = CubicBezierEasing(0.32f, 0.72f, 0.0f, 1.0f)
}
