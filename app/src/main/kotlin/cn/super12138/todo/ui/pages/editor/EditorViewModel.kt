package cn.super12138.todo.ui.pages.editor

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cn.super12138.todo.logic.SettingsRepository
import cn.super12138.todo.logic.TaskRepository
import cn.super12138.todo.logic.TagRepository
import cn.super12138.todo.logic.resolveTag
import cn.super12138.todo.logic.dueTimestamp
import cn.super12138.todo.logic.database.taskTags
import cn.super12138.todo.logic.database.TaskEntity
import cn.super12138.todo.logic.database.Subtask
import cn.super12138.todo.logic.model.Priority
import cn.super12138.todo.logic.withDueDate
import cn.super12138.todo.utils.ConfettiController
import java.util.Locale
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.delay
import kotlinx.coroutines.CancellationException

class EditorViewModel(
    val initialTask: TaskEntity?,
    private val taskRepository: TaskRepository,
    private val settingsRepository: SettingsRepository,
    private val tagRepository: TagRepository,
    private val confettiController: ConfettiController
) : ViewModel() {
    private var initialState = TaskEditorUiState(
        content = initialTask?.content.orEmpty(),
        images = initialTask?.images.orEmpty(),
        details = initialTask?.details.orEmpty(),
        subtasks = initialTask?.subtasks.orEmpty(),
        tags = initialTask?.taskTags.orEmpty(),
        priority = Priority.fromFloat(initialTask?.priority ?: 0f),
        dueDateMillis = initialTask?.dueDateMillis,
        dueTimeMinutes = initialTask?.dueTimeMinutes,
        rollover = initialTask?.rollover ?: false,
        recurrence = cn.super12138.todo.logic.TaskRecurrence.decode(initialTask?.recurrence),
        isCompleted = initialTask?.isCompleted ?: false
    )
    private val localUiState = MutableStateFlow(initialState)
    private val tagOrderFailures = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val tagOrderErrors = tagOrderFailures.asSharedFlow()
    val uiState: StateFlow<TaskEditorUiState> = combine(
        settingsRepository.textFieldAutoFocusFlow, tagRepository.tags, tagRepository.colors,
        settingsRepository.defaultDueTimeFlow, localUiState
    ) { autoFocus, tags, colors, defaultTime, local ->
        local.copy(shouldAutoFocusContent = autoFocus, categoryList = tags,
            tagColors = colors, defaultDueTimeMinutes = defaultTime)
    }.combine(settingsRepository.schedulingPreferencesFlow) { state, preferences ->
        state.copy(schedulingPreferences = preferences)
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5000), initialState)

    private var creationDefaults: kotlinx.coroutines.Job? = null
    private var creationState = initialState

    private val writes = Channel<Unit>(Channel.CONFLATED)
    var persisted = initialTask
        private set
    private var composerId = java.util.UUID.randomUUID().toString()
    private var deleting = false

    private fun edit(change: (TaskEditorUiState) -> TaskEditorUiState) {
        localUiState.update { change(it).copy(saveFailed = false) }
        if (initialTask != null) writes.trySend(Unit)
    }

    init {
        viewModelScope.launch {
            for (signal in writes) {
                // Coalesce typing before waking Room, sync and the launcher widgets.
                if (!localUiState.value.isSaving) delay(180)
                writes.tryReceive()
                creationDefaults?.join()
                val state = localUiState.value
                try {
                    persist(state)
                    if (state.isSaving) localUiState.update { it.copy(isSaved = true) }
                } catch (exception: CancellationException) {
                    throw exception
                } catch (_: Exception) {
                    deleting = false
                    localUiState.update { it.copy(isSaving = false, saveFailed = true) }
                }
            }
        }
        viewModelScope.launch {
            tagRepository.changes.collect { change ->
                fun TaskEditorUiState.updatedTags() = copy(
                    tags = cn.super12138.todo.logic.replaceTag(tags, change.old, change.replacement),
                    category = if (category.trim() == change.old) change.replacement.orEmpty() else category
                )
                initialState = initialState.updatedTags()
                creationState = creationState.updatedTags()
                localUiState.update { it.updatedTags() }
            }
        }
    }

    fun setCreationDefaults(category: String, dueDateMillis: Long?) {
        if (initialTask != null || creationDefaults != null) return
        creationDefaults = viewModelScope.launch {
            val rollover = settingsRepository.rolloverDefaultFlow.first()
            val minutes = if (dueDateMillis != null) settingsRepository.defaultDueTimeFlow.first() else null
            val state = localUiState.value.copy(rollover = rollover, tags = listOf(category).filter { it.isNotBlank() },
                dueDateMillis = dueDateMillis?.let { dueTimestamp(it, minutes) }, dueTimeMinutes = minutes)
            creationState = initialState.copy(rollover = rollover, tags = state.tags, dueDateMillis = state.dueDateMillis,
                dueTimeMinutes = state.dueTimeMinutes)
            localUiState.value = state
        }
    }

    fun setContentText(content: String) = edit { it.copy(content = content) }
    fun addImage(image: studio.camille.vervetwodo.integration.TaskImage) = edit { it.copy(images = it.images + image) }
    fun removeImage(id: String) = edit { state -> state.copy(images = state.images.filterNot { it.id == id }) }
    fun setDetailsText(details: String) = edit { it.copy(details = details) }
    fun addSubtask() = edit {
        it.copy(subtasks = it.subtasks + cn.super12138.todo.logic.database.Subtask(content = ""))
    }
    fun setSubtaskDraft(text: String) = edit { it.copy(subtaskDraft = text) }

    fun addSubtasks(text: String = localUiState.value.subtaskDraft, pastedList: Boolean = false): List<Subtask> {
        val contents = if (pastedList) subtaskLines(text) else listOf(text.trim()).filter { it.isNotEmpty() }
        val added = contents.mapIndexed { index, text ->
            if (index == 0) Subtask(id = composerId, content = text) else Subtask(content = text)
        }
        if (added.isNotEmpty()) {
            composerId = java.util.UUID.randomUUID().toString()
            edit { it.copy(subtasks = it.subtasks + added, subtaskDraft = "") }
        }
        return added
    }

    fun undoAddedSubtasks(ids: Set<String>) = edit { state ->
        state.copy(subtasks = state.subtasks.filterNot { it.id in ids })
    }

    fun restoreSubtask(item: Subtask, index: Int) = edit { state ->
        if (state.subtasks.any { it.id == item.id }) state
        else state.copy(subtasks = state.subtasks.toMutableList().apply { add(index.coerceIn(0, size), item) })
    }
    fun updateSubtask(id: String, content: String) = edit { state ->
        state.copy(subtasks = state.subtasks.map { if (it.id == id) it.copy(content = content) else it })
    }
    fun setSubtaskCompleted(id: String, completed: Boolean) = edit { state ->
        state.copy(subtasks = state.subtasks.map { if (it.id == id) it.copy(isCompleted = completed) else it })
    }
    fun moveSubtask(id: String, target: Int) = edit { state ->
        val from = state.subtasks.indexOfFirst { it.id == id }
        if (from < 0 || target !in state.subtasks.indices || from == target) state
        else state.copy(subtasks = state.subtasks.toMutableList().apply { add(target, removeAt(from)) })
    }

    fun removeSubtask(id: String) = edit { state ->
        state.copy(subtasks = state.subtasks.filterNot { it.id == id })
    }
    fun setCategoryText(category: String) = edit { it.copy(category = category) }
    fun addTag(input: String = localUiState.value.category) {
        val tag = resolveTag(input, uiState.value.categoryList + localUiState.value.tags)
        if (tag.isBlank()) return
        edit { it.copy(tags = (it.tags + tag).distinct(), category = "") }
    }
    fun removeTag(tag: String) = edit { it.copy(tags = it.tags - tag) }
    fun reorderTags(order: List<String>) {
        viewModelScope.launch {
            try {
                tagRepository.setOrder(order)
            } catch (exception: CancellationException) {
                throw exception
            } catch (_: Exception) {
                tagOrderFailures.emit(Unit)
            }
        }
    }
    fun setPriority(priority: Priority) = edit { it.copy(priority = priority) }
    fun setDueDate(date: Long?) = edit {
        val time = if (date == null) null else if (it.dueDateMillis == null) uiState.value.defaultDueTimeMinutes else it.dueTimeMinutes
        it.copy(dueDateMillis = date?.let { day -> dueTimestamp(day, time) }, dueTimeMinutes = time,
            recurrence = it.recurrence.withDueDate(it.dueDateMillis, date))
    }
    fun setRollover(value: Boolean) = edit { it.copy(rollover = value) }
    fun setRecurrence(recurrence: cn.super12138.todo.logic.TaskRecurrence?) = edit { it.copy(recurrence = recurrence) }
    fun setDueTime(minutes: Int?) = edit {
        require(minutes == null || minutes in 0..1439)
        it.copy(dueTimeMinutes = if (it.dueDateMillis == null) null else minutes,
            dueDateMillis = it.dueDateMillis?.let { date -> dueTimestamp(date, minutes) })
    }

    fun setSchedule(dateMillis: Long?, minutes: Int?) = edit {
        require(minutes == null || minutes in 0..1439)
        val time = minutes.takeIf { dateMillis != null }
        it.copy(dueDateMillis = dateMillis?.let { day -> dueTimestamp(day, time) },
            dueTimeMinutes = time, recurrence = it.recurrence.withDueDate(it.dueDateMillis, dateMillis))
    }
    fun setCompleted(completed: Boolean) = edit { it.copy(isCompleted = completed) }

    fun isModified(): Boolean {
        val state = localUiState.value
        val initial = if (initialTask == null) creationState else initialState
        return state.images != initial.images || state.content != initial.content || state.details != initial.details ||
            state.tags != initial.tags || state.category.isNotBlank() || state.priority != initial.priority ||
            state.isCompleted != initial.isCompleted || state.dueDateMillis != initial.dueDateMillis ||
            state.dueTimeMinutes != initial.dueTimeMinutes || state.subtasks != initial.subtasks ||
            state.rollover != initial.rollover || state.subtaskDraft.isNotBlank() || state.recurrence != initial.recurrence
    }

    fun showDeleteConfirmDialog() = localUiState.update { it.copy(showDeleteConfirmDialog = true) }
    fun hideDeleteConfirmDialog() = localUiState.update { it.copy(showDeleteConfirmDialog = false) }

    fun revertAll() {
        val baseline = if (initialTask == null) creationState else initialState
        edit { baseline }
    }

    fun retry() { if (initialTask == null) finishEditing() else edit { it } }

    fun finishEditing() {
        if (localUiState.value.isSaving || initialTask == null && localUiState.value.content.isBlank()) return
        localUiState.update { it.copy(isSaving = true, saveFailed = false) }
        writes.trySend(Unit)
    }

    private suspend fun persist(state: TaskEditorUiState) {
        val previous = persisted
        if (deleting || initialTask == null && state.content.isBlank() && !isModified()) {
            if (previous != null) persisted = taskRepository.saveEditorChange(previous, null)
            return
        }
        if (state.content.isBlank()) return
        if (initialTask != null && previous == initialTask && !isModified()) return
        val title = if (state.content == initialState.content) state.content else
            state.content.trim().replaceFirstChar { it.uppercase(Locale.ROOT) }
        val tags = state.tags
        val completedEntries = if (state.subtasks == initialState.subtasks) state.subtasks else
            state.subtasks.filter { it.content.isNotBlank() }.map { it.copy(content = it.content.trim()) }
        val entry = state.subtaskDraft.trim().takeIf { it.isNotEmpty() }?.let { Subtask(id = composerId, content = it) }
        val steps = completedEntries + listOfNotNull(entry)
        val next = (previous ?: TaskEntity(content = title, priority = state.priority.value,
            createdAtMillis = System.currentTimeMillis())).copy(content = title, details = state.details,
            tags = if (tags == initialTask?.taskTags) initialTask.tags else tags,
            category = if (tags == initialTask?.taskTags) initialTask.category else tags.firstOrNull().orEmpty(),
            subtasks = steps, images = state.images.filter { image -> image.step.isEmpty() || steps.any { it.id == image.step } },
            priority = state.priority.value, dueDateMillis = state.dueDateMillis, dueTimeMinutes = state.dueTimeMinutes,
            rollover = state.rollover, recurrence = state.recurrence?.encode(), isCompleted = state.isCompleted)
        if (next == previous) return
        if (previous?.taskTags != tags) settingsRepository.ensureTagColors(tagRepository.tags.first() + tags)
        val saved = checkNotNull(taskRepository.saveEditorChange(previous, next))
        // Retain the editor's last values as the merge base for subsequent local changes.
        persisted = next.copy(id = saved.id, timeZone = saved.timeZone, calendarDate = saved.calendarDate)
    }

    fun deleteTask() {
        deleting = true
        finishEditing()
    }

    fun setConfettiVisibility(visible: Boolean) = confettiController.setVisibility(visible)
}

/** One pasted line is one checklist step; blank lines and common bullet markers are ignored. */
internal fun subtaskLines(text: String): List<String> = text.lineSequence()
    .map { it.trim().replace(Regex("^(?:[-*•]|\\d+[.)])\\s+"), "").trim() }
    .filter { it.isNotEmpty() }.toList()
