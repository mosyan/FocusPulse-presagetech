import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

val localProps = Properties().apply {
    val f = rootProject.file("local.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
val presageApiKey = (System.getenv("PRESAGE_API_KEY")
    ?: localProps.getProperty("PRESAGE_API_KEY")
    ?: "").replace("\"", "\\\"")

android {
    namespace = "com.mosyan.focuspulse"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.mosyan.focuspulse"
        minSdk = 28
        targetSdk = 36
        versionCode = 1
        versionName = "1.0.0"

        buildConfigField("String", "PRESAGE_API_KEY", "\"$presageApiKey\"")

        ndk {
            abiFilters += listOf("arm64-v8a")
        }
    }

    buildFeatures {
        buildConfig = true
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }

    kotlinOptions {
        jvmTarget = "17"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
}

dependencies {
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.core:core-ktx:1.16.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.9.2")
    implementation("androidx.camera:camera-view:1.5.0")

    implementation("com.presagetech:smartspectra:3.5.0")
}
