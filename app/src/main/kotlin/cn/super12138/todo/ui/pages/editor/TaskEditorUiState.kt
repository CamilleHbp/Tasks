package cn.super12138.todo.ui.pages.editor

import cn.super12138.todo.logic.dueTimestamp
import cn.super12138.todo.logic.model.Priority
import cn.super12138.todo.logic.withDueDate

data class TaskEditorUiState(
    val content: String = "",
    val category: String = "",
    val tags: List<String> = emptyList(),
    val images: List<studio.camille.vervetwodo.integration.TaskImage> = emptyList(),
    val details: String = "",
    val subtasks: List<cn.super12138.todo.logic.database.Subtask> = emptyList(),
    val subtaskDraft: String = "",
    val tagColors: Map<String, Int> = emptyMap(),
    val schedulingPreferences: cn.super12138.todo.logic.SchedulingPreferences = cn.super12138.todo.logic.SchedulingPreferences(),
    val defaultDueTimeMinutes: Int = cn.super12138.todo.logic.DEFAULT_DUE_TIME_MINUTES,
    val dueTimeMinutes: Int? = null,
    val priority: Priority = Priority.Default,
    val dueDateMillis: Long? = null,
    val rolledTo: String = "",
    val rollover: Boolean = false,
    val recurrence: cn.super12138.todo.logic.TaskRecurrence? = null,
    val isCompleted: Boolean = false,
    val categoryList: List<String> = emptyList(),
    val shouldAutoFocusContent: Boolean = false,
    val showDeleteConfirmDialog: Boolean = false,
    val isSaving: Boolean = false,
    val isSaved: Boolean = false,
    val saveFailed: Boolean = false
)

// Confirming the same day is an explicit plan, even when the timestamp stays identical.
internal fun TaskEditorUiState.reschedule(date: Long?, minutes: Int?): TaskEditorUiState {
    require(minutes == null || minutes in 0..1439)
    return copy(
        dueDateMillis = date?.let { dueTimestamp(it, minutes) },
        dueTimeMinutes = minutes.takeIf { date != null },
        recurrence = recurrence.withDueDate(dueDateMillis, date),
        rolledTo = ""
    )
}
