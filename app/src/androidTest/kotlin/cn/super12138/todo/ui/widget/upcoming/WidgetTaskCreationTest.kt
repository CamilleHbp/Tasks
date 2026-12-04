package cn.super12138.todo.ui.widget.upcoming

import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.compose.ui.test.performScrollToKey
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.test.hasContentDescription

import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.performScrollToNode
import androidx.compose.ui.test.hasAnyAncestor
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.assertIsSelected
import androidx.compose.ui.test.performImeAction

import android.content.Intent
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.performTextReplacement
import androidx.compose.ui.test.performScrollTo
import androidx.test.core.app.ActivityScenario
import androidx.test.platform.app.InstrumentationRegistry
import cn.super12138.todo.R
import cn.super12138.todo.logic.TaskRepository
import cn.super12138.todo.logic.database.TaskEntity
import cn.super12138.todo.logic.database.taskTags
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Rule
import org.junit.Test
import org.koin.core.context.GlobalContext
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

class WidgetTaskCreationTest {
    @get:Rule val compose = createEmptyComposeRule()
    private val context = InstrumentationRegistry.getInstrumentation().targetContext
    private val repository get() = GlobalContext.get().get<TaskRepository>()
    private val title = "Widget creation test ${UUID.randomUUID()}"
    private val seedTitle = "$title seed"

    @After fun removeCreatedTask() = runBlocking {
        val ids = repository.getAllTasks().first().filter { it.content == title || it.content == seedTitle }.map { it.id }.toSet()
        if (ids.isNotEmpty()) repository.deleteTaskFromIds(ids)
    }

    @Test fun savesSelectedTagAndTodayAfterRecreationThenCloses() {
        withEditor("Widget test") { scenario, _ ->
            enterTitle()
            scenario.recreate()
            compose.onNode(hasSetTextAction() and hasText(title)).assertExists()
            createTask()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            val task = runBlocking { repository.getAllTasks().first().single { it.content == title } }
            assertEquals("Widget test", task.category)
            assertEquals(LocalDate.now(), Instant.ofEpochMilli(task.dueDateMillis!!).atZone(ZoneId.systemDefault()).toLocalDate())
            assertNotNull(task.createdAtMillis)
        }
    }

    @Test fun savesWithoutCategoryThenCloses() {
        withEditor("") { scenario, _ ->
            enterTitle()
            createTask()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            val task = runBlocking { repository.getAllTasks().first().single { it.content == title } }
            assertEquals("", task.category)
        }
    }

    @Test fun newlyDatedTaskUsesConfiguredDefaultTime() {
        val settings = GlobalContext.get().get<cn.super12138.todo.logic.SettingsRepository>()
        val original = runBlocking { settings.defaultDueTimeFlow.first() }
        try {
            runBlocking { settings.setDefaultDueTime(9 * 60 + 15) }
            withEditor("") { scenario, _ ->
                enterTitle()
                createTask()
                compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
                val task = runBlocking { repository.getAllTasks().first().single { it.content == title } }
                assertEquals(555, task.dueTimeMinutes)
                assertEquals(9, Instant.ofEpochMilli(task.dueDateMillis!!).atZone(ZoneId.systemDefault()).hour)
            }
        } finally {
            runBlocking { settings.setDefaultDueTime(original) }
        }
    }

    @Test fun discardPopulatedDraftLeavesNoTask() {
        withEditor("Widget test") { scenario, _ ->
            enterTitle()
            compose.onNodeWithContentDescription(context.getString(R.string.action_back)).performClick()
            compose.onNodeWithText(context.getString(R.string.tip_discard_changes)).assertExists()
            compose.onNodeWithText(context.getString(R.string.action_confirm)).performClick()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            assertFalse(runBlocking { repository.getAllTasks().first().any { it.content == title } })
        }
    }

    @Test fun blankWidgetEditorClosesWithoutCreatingATask() {
        withEditor("Widget test") { scenario, _ ->
            compose.onNodeWithContentDescription(context.getString(R.string.action_back)).performClick()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            assertFalse(runBlocking { repository.getAllTasks().first().any { it.content.isBlank() } })
        }
    }

    @Test fun suggestsTagsFromCompletedTasksAndSavesSelectionAfterRecreation() {
        val tag = "Existing ${UUID.randomUUID()}"
        withEditor("") { scenario, _ ->
            runBlocking {
                repository.insertTask(TaskEntity(content = seedTitle, category = tag, isCompleted = true, priority = 0f))
            }
            enterTitle()
            compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription(context.getString(R.string.editor_find_tag)))
            compose.onNodeWithContentDescription(context.getString(R.string.editor_find_tag))
                .performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
            compose.onNode(hasSetTextAction() and hasText(context.getString(R.string.editor_find_tag)))
                .performTextReplacement(tag.take(16).uppercase())
            compose.waitUntil(10_000) {
                compose.onAllNodes(hasText(tag) and !hasSetTextAction()).fetchSemanticsNodes().isNotEmpty()
            }
            compose.onNode(hasText(tag) and hasAnyAncestor(hasTestTag("editor-tags-options"))).performScrollTo().performClick().assertIsSelected()
            scenario.recreate()
            compose.onNode(hasText(tag) and hasAnyAncestor(hasTestTag("editor-tags-options"))).assertIsSelected()
            compose.onNodeWithText(context.getString(R.string.action_confirm)).performClick()
            createTask()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            val task = runBlocking { repository.getAllTasks().first().single { it.content == title } }
            assertEquals(tag, task.category)
        }
    }

    @Test fun typedCaseVariantReusesExistingTagOnSave() {
        val tag = "Existing ${UUID.randomUUID()}"
        withEditor("") { scenario, activity ->
            runBlocking { repository.insertTask(TaskEntity(content = seedTitle, category = tag, priority = 0f)) }
            enterTitle()
            compose.runOnIdle {
                WindowCompat.getInsetsController(activity.window, activity.window.decorView).hide(WindowInsetsCompat.Type.ime())
            }
            compose.waitUntil(5_000) {
                ViewCompat.getRootWindowInsets(activity.window.decorView)?.isVisible(WindowInsetsCompat.Type.ime()) == false
            }
            compose.onNode(hasScrollToNodeAction()).performScrollToKey("tags")
            compose.onNodeWithContentDescription(context.getString(R.string.editor_find_tag))
                .performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
            compose.onNode(hasSetTextAction() and hasText(context.getString(R.string.editor_find_tag)))
                .performTextReplacement("  ${tag.uppercase()}  ")
            compose.onNode(hasSetTextAction() and hasText(context.getString(R.string.editor_find_tag))).performImeAction()
            compose.onNodeWithText(context.getString(R.string.action_confirm)).performClick()
            createTask()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            val task = runBlocking { repository.getAllTasks().first().single { it.content == title } }
            assertEquals(tag, task.category)
        }
    }

    @Test fun detailsMultipleTagsAndDefaultTimeSurviveRecreation() {
        withEditor("Work") { scenario, _ ->
            enterTitle()
            compose.onNodeWithText(context.getString(R.string.editor_add_details)).performScrollTo().performClick()
            compose.onNode(hasSetTextAction() and hasText(context.getString(R.string.task_details)))
                .performTextInput("Bring the drawings\nConfirm the measurements")
            compose.onNode(hasScrollToNodeAction()).performScrollToNode(hasContentDescription(context.getString(R.string.editor_find_tag)))
            compose.onNodeWithContentDescription(context.getString(R.string.editor_find_tag))
                .performSemanticsAction(androidx.compose.ui.semantics.SemanticsActions.OnClick)
            compose.onNode(hasSetTextAction() and hasText(context.getString(R.string.editor_find_tag)))
                .performTextReplacement("Home")
            compose.onNodeWithText(context.getString(R.string.editor_assign_tag, "Home")).performScrollTo().performClick()
            scenario.recreate()
            compose.onNode(hasText("Home") and hasAnyAncestor(hasTestTag("editor-tags-options"))).assertIsSelected()
            compose.onNodeWithText(context.getString(R.string.action_confirm)).performClick()
            createTask()
            compose.waitUntil(10_000) { scenario.state == androidx.lifecycle.Lifecycle.State.DESTROYED }
            val task = runBlocking { repository.getAllTasks().first().single { it.content == title } }
            assertEquals(listOf("Work", "Home"), task.taskTags)
            assertEquals("Bring the drawings\nConfirm the measurements", task.details)
            assertEquals(600, task.dueTimeMinutes)
        }
    }

    private fun enterTitle() {
        compose.onNode(hasSetTextAction() and hasText(context.getString(R.string.placeholder_add_todo)))
            .performTextInput(title)
    }

    private fun createTask() {
        compose.onNodeWithText(context.getString(R.string.editor_create_task)).performClick()
    }

    private fun withEditor(category: String, block: (ActivityScenario<WidgetTaskCreationActivity>, WidgetTaskCreationActivity) -> Unit) {
        val intent = Intent(context, WidgetTaskCreationActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra(WidgetTaskCreationActivity.EXTRA_CATEGORY, category)
        ActivityScenario.launch<WidgetTaskCreationActivity>(intent).use { scenario ->
            lateinit var activity: WidgetTaskCreationActivity
            scenario.onActivity { activity = it }
            compose.waitForIdle()
            block(scenario, activity)
        }
    }
}
