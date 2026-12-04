package cn.super12138.todo

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.test.*
import cn.super12138.todo.ui.components.TagManagementDialog
import cn.super12138.todo.ui.pages.collections.TaskCollectionPage
import cn.super12138.todo.logic.model.TaskViewMode
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import cn.super12138.todo.logic.sync.SyncRepository
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.koin.core.context.GlobalContext

class TagSharingUiTest {
    @get:Rule val ui = createComposeRule()

    @Test fun acceptHandleAndCodeThenLeaveOneOfTwoTags() {
        val instrumentation = InstrumentationRegistry.getInstrumentation()
        val args = InstrumentationRegistry.getArguments()
        val origin = args.getString("sharingOrigin").orEmpty()
        assumeTrue(origin.startsWith("http://127.0.0.1:"))
        val repo = GlobalContext.get().get<SyncRepository>()
        val context = instrumentation.targetContext
        fun label(id:Int) = context.getString(id)
        val screen = mutableStateOf("list")
        val tag = "Android planning"
        ui.setContent {
            when (screen.value) {
                "create" -> TagManagementDialog("", onDismiss = { screen.value = "list" })
                "cloud" -> cn.super12138.todo.ui.pages.collections.TagCloudPage({}, {})
                "list" -> TaskCollectionPage(TaskViewMode.Tags, {}, {}, {}, {}, tagScope = tag)
            }
        }
        if (!repo.status.value.state.authenticated) {
            ui.onNodeWithContentDescription(label(R.string.share_tag)).performClick()
            ui.onNodeWithText(label(R.string.sync_server)).performScrollTo().performClick()
            ui.onNode(hasSetTextAction() and hasText(label(R.string.sync_server))).performTextReplacement(origin)
            ui.onNodeWithText(label(R.string.sync_code)).performTextInput(args.getString("accessCode")!!)
            ui.onNodeWithText(label(R.string.sync_connect)).performScrollTo().performClick()
            ui.waitUntil(40000) {
                ui.onAllNodesWithText(label(R.string.share_create_code)).fetchSemanticsNodes().isNotEmpty()
            }
            ui.onNodeWithText(label(R.string.action_close)).performClick()
        } else {
            assertTrue(runBlocking { repo.connect(origin, args.getString("accessCode")!!) })
        }
        ui.runOnIdle { screen.value = "create" }
        ui.onNodeWithText(label(R.string.action_save)).assertIsNotEnabled()
        ui.onNodeWithText(label(R.string.tag_name)).performTextInput(tag)
        ui.onNodeWithText(label(R.string.action_save)).performScrollTo().assertIsEnabled()
        fun capture(name: String) {
            ui.waitForIdle()
            val capture = instrumentation.uiAutomation.executeShellCommand("screencap -p")
            android.os.ParcelFileDescriptor.AutoCloseInputStream(capture).use { input ->
                context.cacheDir.resolve("sharing-$name.png").outputStream().use { input.copyTo(it) }
            }
        }
        capture("create")
        ui.onNodeWithText(label(R.string.action_save)).performClick()
        ui.onNodeWithContentDescription(label(R.string.share_tag)).performClick()
        ui.waitUntil(60000) {
            ui.onAllNodes(hasText(label(R.string.share_create_code)) and isEnabled()).fetchSemanticsNodes().isNotEmpty()
        }
        ui.onNodeWithText(label(R.string.share_create_code)).performScrollTo().performClick()
        ui.waitUntil(60000) { ui.onAllNodesWithText(label(R.string.share_copy)).fetchSemanticsNodes().isNotEmpty() }
        val link = ui.onNodeWithText("#invite=", substring = true).fetchSemanticsNode()
            .config[androidx.compose.ui.semantics.SemanticsProperties.EditableText].text
        assertTrue(link.startsWith("$origin/#invite="))
        context.cacheDir.resolve("fixture-invitation").writeText(link.substringAfter("#invite="))
        ui.onNodeWithText(label(R.string.share_copy)).performScrollTo().performClick()
        ui.waitUntil { ui.onAllNodesWithText(label(R.string.share_copied)).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(label(R.string.action_close)).performClick()
        ui.onNodeWithContentDescription(label(R.string.share_tag)).assertIsDisplayed()
        capture("existing")
        ui.onNodeWithContentDescription(label(R.string.share_tag)).performClick()
        ui.onNodeWithText(label(R.string.profile_handle)).performTextInput("lee")
        ui.waitUntil(20000) { ui.onAllNodes(hasContentDescription(label(R.string.share_add)) and isEnabled()).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithContentDescription(label(R.string.share_add)).performScrollTo().performClick()
        ui.waitUntil(60000) {
            ui.onAllNodes(hasText(label(R.string.share_invite)) and isEnabled()).fetchSemanticsNodes().isNotEmpty()
        }
        ui.onNodeWithText(label(R.string.share_invite)).performScrollTo().performClick()
        ui.onAllNodesWithText(label(R.string.share_invite)).onLast().performClick()
        ui.waitUntil(60000) { ui.onAllNodesWithText(label(R.string.share_sent)).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(label(R.string.action_close)).performClick()
        ui.runOnIdle { screen.value = "cloud" }
        val pill = ui.onNode(hasContentDescription(tag, substring = true) and hasClickAction())
        ui.waitUntil(30000) { pill.isDisplayed() }
        pill.performScrollTo().performTouchInput { longClick() }
        ui.onNodeWithText(label(R.string.share_action)).assertIsDisplayed()
        capture("long-press")
        ui.onNodeWithText(label(R.string.share_action)).performClick()
        ui.onNodeWithText(label(R.string.share_create_code)).assertExists()
        ui.onNodeWithText(label(R.string.action_close)).performClick()

        assertEquals("sam", runBlocking { repo.profile(org.json.JSONObject().put("action", "get")).getString("handle") })
        val inbox = runBlocking { repo.tagSharing("list").getJSONArray("invitations") }
        assertTrue("Expected an incoming handle invitation, found ${inbox.length()}", inbox.length() > 0)
        val badge = context.resources.getQuantityString(R.plurals.pending_invitations, 1, 1)
        ui.onNodeWithContentDescription(badge).performClick()
        try {
            ui.waitUntil(30000) { ui.onAllNodesWithText("Errands", substring = true).fetchSemanticsNodes().isNotEmpty() }
        } catch (error: AssertionError) {
            throw AssertionError(ui.onAllNodes(isRoot()).printToString(), error)
        }
        ui.onNodeWithText(label(R.string.share_accept)).performScrollTo().performClick()
        ui.waitUntil(60000) { ui.onAllNodesWithText(label(R.string.share_accepted)).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(label(R.string.share_code)).performTextReplacement(args.getString("invitation")!!)
        ui.onNodeWithText(label(R.string.share_preview)).performScrollTo().performClick()
        ui.waitUntil(60000) { ui.onAllNodesWithText("Garden",substring=true).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(label(R.string.share_accept)).performScrollTo().performClick()
        fun sharedNames():Set<String> = runBlocking {
            repo.synchronize()
            repo.tagSharing("list").getJSONObject("tagsByName").keys().asSequence().toSet()
        }
        ui.waitUntil(40000) { sharedNames().containsAll(listOf("Errands","Garden")) }
        val visible = repo.status.value.state.records.filter {it.kind=="task" && it.value("title")=="Blue paint" && it.value("deleted")!="true"}
        assertEquals(1,visible.size)
        assertEquals("true",visible.single().value("completed"))
        assertFalse(repo.status.value.state.records.any {it.kind=="tag" && it.value("name")=="Private"})
        runBlocking { repo.tagSharing("leave","Errands") }
        ui.waitUntil(40000) { sharedNames()==setOf("Garden", tag) && repo.status.value.state.records.none {
            it.kind=="tag" && it.value("name")=="Errands" && it.value("deleted")!="true"
        } }
        assertEquals(1,repo.status.value.state.records.count{it.kind=="task" && it.value("title")=="Blue paint" && it.value("deleted")!="true"})
    }
}
