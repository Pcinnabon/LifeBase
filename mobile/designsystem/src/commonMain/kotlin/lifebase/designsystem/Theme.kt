package lifebase.designsystem

import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Shapes
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf

/** Small radii of the "Platform" style: elements, rows and cards (Tokens.kt). */
val LifeBaseShapes: Shapes = Shapes(
    extraSmall = RoundedCornerShape(LifeBaseRadius.Element),
    small = RoundedCornerShape(LifeBaseRadius.Element),
    medium = RoundedCornerShape(LifeBaseRadius.Row),
    large = RoundedCornerShape(LifeBaseRadius.Card),
    extraLarge = RoundedCornerShape(LifeBaseRadius.Card),
)

private val LocalLifeBaseColors = staticCompositionLocalOf { LightLifeBaseColors }

/**
 * The LifeBase theme for Android and iOS: Material 3 with the colours and shapes of
 * design/tokens.json, plus the sections' colours and the rating scale.
 */
@Composable
fun LifeBaseTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit,
) {
    val colors = if (darkTheme) DarkLifeBaseColors else LightLifeBaseColors
    CompositionLocalProvider(LocalLifeBaseColors provides colors) {
        MaterialTheme(
            colorScheme = if (darkTheme) DarkColorScheme else LightColorScheme,
            shapes = LifeBaseShapes,
            content = content,
        )
    }
}

object LifeBaseTheme {
    /** Colours beyond Material's ColorScheme: focus, sections, ratings. */
    val colors: LifeBaseColors
        @Composable
        @ReadOnlyComposable
        get() = LocalLifeBaseColors.current
}
