// The Kotlin Multiplatform project for the Android and iOS apps (stage 11).
// For now it holds only the design system, the Compose theme generated from
// design/tokens.json; CI compiles it so the generated code always builds.

pluginManagement {
    repositories {
        gradlePluginPortal()
        google()
        mavenCentral()
    }
}

dependencyResolutionManagement {
    repositories {
        google()
        mavenCentral()
    }
}

rootProject.name = "lifebase-mobile"

include(":designsystem")
