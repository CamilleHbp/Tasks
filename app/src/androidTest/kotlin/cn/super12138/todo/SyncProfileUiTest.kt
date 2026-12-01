package cn.super12138.todo

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.ui.Modifier
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.test.platform.app.InstrumentationRegistry
import cn.super12138.todo.logic.sync.SyncRepository
import cn.super12138.todo.ui.pages.settings.SyncProfileFields
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assume.assumeTrue
import org.junit.Rule
import org.junit.Test
import org.koin.core.context.GlobalContext

class SyncProfileUiTest {
    @get:Rule val ui = createComposeRule()

    @Test fun confirmPairingAndRename() {
        val args = InstrumentationRegistry.getArguments()
        val origin = args.getString("profileOrigin").orEmpty()
        assumeTrue(origin.startsWith("http://127.0.0.1:"))
        val repo = GlobalContext.get().get<SyncRepository>()
        runBlocking { repo.connect(origin, args.getString("accessCode")!!) }
        val context = InstrumentationRegistry.getInstrumentation().targetContext
        val preview = context.getString(R.string.profile_preview)
        val confirm = context.getString(R.string.profile_confirm)
        val save = context.getString(R.string.profile_save)
        val newName = args.getString("displayName")!!
        ui.setContent { Column(Modifier.verticalScroll(rememberScrollState())) { SyncProfileFields(repo) } }
        ui.onNodeWithText(context.getString(R.string.profile_code)).performTextInput(args.getString("pairingCode")!!)
        ui.onNodeWithText(preview).performScrollTo().performClick()
        ui.waitUntil(15000) { ui.onAllNodesWithText(confirm).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(confirm).performScrollTo().performClick()
        ui.waitUntil(15000) { ui.onAllNodesWithText(preview).fetchSemanticsNodes().isNotEmpty() }
        ui.onNodeWithText(context.getString(R.string.profile_name)).performTextReplacement(newName)
        ui.onNodeWithText(save).performScrollTo().performClick()
        ui.waitUntil(15000) {
            runBlocking { repo.profile(JSONObject().put("action", "get")).optString("name") } == newName
        }
        assertEquals(newName, runBlocking { repo.profile(JSONObject().put("action", "get")).getString("name") })
    }
}
