plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Reuse the approved brand favicon as the Android launcher icon.
// Keeping the source in public/images/brand avoids a second, divergent logo asset.
val generateBrandLauncherIcon by tasks.registering(Copy::class) {
    val brandIcon = rootProject.projectDir.parentFile.resolve("public/images/brand/favicon.png")
    from(brandIcon)
    into(layout.buildDirectory.dir("generated/res/brandIcon/mipmap-nodpi"))
    rename { "ic_launcher.png" }
}

android {
    namespace = "br.com.meuvalepix.app"
    compileSdk = 35

    sourceSets.getByName("main").res.srcDir(layout.buildDirectory.dir("generated/res/brandIcon"))

    defaultConfig {
        applicationId = "br.com.meuvalepix.app"
        minSdk = 24
        targetSdk = 34
        versionCode = 11
        versionName = "1.9.0"
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

tasks.named("preBuild").configure {
    dependsOn(generateBrandLauncherIcon)
}

dependencies {
    implementation("androidx.core:core-ktx:1.15.0")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("androidx.activity:activity-ktx:1.10.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.8.7")
    implementation("com.google.android.material:material:1.12.0")
    implementation("com.google.zxing:core:3.5.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.9.0")
}
