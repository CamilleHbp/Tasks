package cn.super12138.todo

import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import cn.super12138.todo.logic.sync.SyncRepository
import cn.super12138.todo.ui.pages.collections.TagSharingDialog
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
        assertTrue(runBlocking { repo.connect(origin,args.getString("accessCode")!!) })
        val context = instrumentation.targetContext
        fun label(id:Int) = context.getString(id)
        ui.setContent { TagSharingDialog(null,repo,{}, {}) }
        ui.waitUntil(20000) { ui.onAllNodesWithText("Errands",substring=true).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(label(R.string.share_accept)).performScrollTo().performClick()
        ui.waitUntil(20000) { ui.onAllNodesWithText(label(R.string.share_accepted)).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(label(R.string.share_code)).performTextReplacement(args.getString("invitation")!!)
        ui.onNodeWithText(label(R.string.share_preview)).performScrollTo().performClick()
        ui.waitUntil(20000) { ui.onAllNodesWithText("Garden",substring=true).fetchSemanticsNodes().isNotEmpty() }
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
        ui.waitUntil(40000) { sharedNames()==setOf("Garden") && repo.status.value.state.records.none {
            it.kind=="tag" && it.value("name")=="Errands" && it.value("deleted")!="true"
        } }
        assertEquals(1,repo.status.value.state.records.count{it.kind=="task" && it.value("title")=="Blue paint" && it.value("deleted")!="true"})
    }
}
