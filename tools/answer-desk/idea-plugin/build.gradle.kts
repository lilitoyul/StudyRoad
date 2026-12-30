plugins {
    kotlin("jvm") version "2.4.0"
    id("org.jetbrains.intellij.platform") version "2.20.1"
}

group = "studyroad"
version = "0.1.0"
val ideaHome = providers.gradleProperty("ideaHome")

repositories {
    mavenCentral()
    intellijPlatform { defaultRepositories() }
}
dependencies {
    intellijPlatform {
        local(ideaHome.get())
        bundledPlugin("com.intellij.modules.jcef")
    }
}
kotlin { jvmToolchain(25) }
intellijPlatform {
    pluginConfiguration {
        ideaVersion {
            sinceBuild = "262"
            untilBuild = "263.*"
        }
    }
}
