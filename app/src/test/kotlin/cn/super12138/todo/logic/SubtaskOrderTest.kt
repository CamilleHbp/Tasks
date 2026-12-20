package cn.super12138.todo.logic

import cn.super12138.todo.logic.database.Subtask
import cn.super12138.todo.logic.database.inDisplayOrder
import org.junit.Assert.assertEquals
import org.junit.Test

class SubtaskOrderTest {
    @Test fun checkingOutOfOrderAndReopeningKeepsOriginalPositions() {
        val steps = listOf("A", "B", "C", "D").map { Subtask(it) }
        val checked = steps.map { it.copy(isCompleted = it.content in listOf("D", "B")) }
        assertEquals(listOf("A", "C", "B", "D"), checked.inDisplayOrder().map { it.content })
        val reopened = checked.map { if (it.content == "B") it.copy(isCompleted = false) else it }
        assertEquals(steps.map { it.id }, reopened.inDisplayOrder().map { it.id })
    }
}
