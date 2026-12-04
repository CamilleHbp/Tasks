package cn.super12138.todo.ui.navigation

import androidx.navigation3.runtime.NavKey
import cn.super12138.todo.logic.database.TaskEntity
import kotlinx.serialization.Serializable

@Serializable
sealed class VerveDoScreen : NavKey {
    @Serializable
    data object Overview : VerveDoScreen()

    @Serializable
    data object Tasks : VerveDoScreen()

    @Serializable
    data class TaskCollection(val configuration: String, val tagScope: String? = null) : VerveDoScreen()

    @Serializable
    data class TaskDetail(val taskId: Int, val tagScope: String? = null) : VerveDoScreen()

    @Serializable
    sealed class Settings : VerveDoScreen() {
        @Serializable
        data object Main : Settings()

        @Serializable
        data object Appearance : Settings()

        @Serializable
        data object AppearanceDarkMode : Settings()

        @Serializable
        data object Interface : Settings()

        @Serializable
        data object Data : Settings()

        @Serializable
        data object About : Settings()

        // @Serializable
        // data object AboutEasterEgg : Settings()

        @Serializable
        data object AboutLicence : Settings()

        @Serializable
        data object DeveloperOptions : Settings()

        @Serializable
        data object DeveloperOptionsPadding : Settings()
    }

    @Serializable
    sealed class Editor : VerveDoScreen() {
        @Serializable
        data class Add(val initialTag: String = "") : Editor()

        @Serializable
        data class Edit(val task: TaskEntity, val tagScope: String? = null) : Editor()
    }
}
