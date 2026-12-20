package cn.super12138.todo.logic

import cn.super12138.todo.logic.database.TaskEntity
import cn.super12138.todo.ui.pages.editor.TaskEditorUiState
import cn.super12138.todo.ui.pages.editor.reschedule
import java.time.LocalDate
import java.time.ZoneId
import org.junit.Assert.*
import org.junit.Test

class ManualScheduleTest {
    private val today = LocalDate.of(2026, 12, 19)
    private val day = today.atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
    private val carried = TaskEditorUiState(
        dueDateMillis = dueTimestamp(day, 600), dueTimeMinutes = 600,
        rolledTo = today.toString(), rollover = true,
        recurrence = TaskRecurrence(RepeatFrequency.Monthly, anchor = "2026-11-15")
    )

    @Test fun confirmingTodayChangesOnlyTheCarryoverMarker() {
        assertEquals(carried.copy(rolledTo = ""), carried.reschedule(day, 600))
    }

    @Test fun choosingFourteenHundredRetainsFutureRolloverAndRecurrence() {
        val edited = carried.reschedule(carried.dueDateMillis, 840)
        assertEquals("", edited.rolledTo)
        assertEquals(dueTimestamp(day, 840), edited.dueDateMillis)
        assertTrue(edited.rollover)
        assertEquals(carried.recurrence, edited.recurrence)
    }

    @Test fun bulkEditsClearTheMarkerForChangesOrExplicitScheduling() {
        val task = TaskEntity("Call", priority = 1f, dueDateMillis = carried.dueDateMillis,
            dueTimeMinutes = 600, rollover = true, rolledTo = today.toString())
        assertEquals(task.rolledTo, BulkTaskEdit(priority = 1f).applyTo(task).rolledTo)
        assertEquals("", BulkTaskEdit(priority = 2f).applyTo(task).rolledTo)
        val edited = BulkTaskEdit(changeDueDate = true, dueDateMillis = day, dueTimeMinutes = 600).applyTo(task)
        assertEquals("", edited.rolledTo)
        assertTrue(edited.rollover)
    }
}
