// The LifeBase design system for Compose Multiplatform. Only a JVM target for now, so
// CI compiles it on Linux without the Android SDK or a Mac; the Android and iOS
// targets are added with the apps in stages 11 and 12.

plugins {
    alias(libs.plugins.kotlin.multiplatform)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.compose.multiplatform)
}

kotlin {
    jvmToolchain(21)
    jvm()

    sourceSets {
        commonMain.dependencies {
            implementation(libs.compose.runtime)
            implementation(libs.compose.foundation)
            api(libs.compose.material3)
        }
    }
}
