package cn.super12138.todo.ui.pages.settings

import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.stringResource
import cn.super12138.todo.R
import cn.super12138.todo.logic.sync.SyncRepository
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
internal fun SyncProfileFields(repository: SyncRepository) {
    val scope = rememberCoroutineScope()
    val uri = LocalUriHandler.current
    var name by remember { mutableStateOf("") }
    var handle by remember { mutableStateOf("") }
    var code by remember { mutableStateOf("") }
    var linked by remember { mutableStateOf(false) }
    var target by remember { mutableStateOf<JSONObject?>(null) }
    var tasksAccount by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    fun display(p: JSONObject) {
        linked=p.has("id")
        name=p.optString("name")
        handle=p.optString("handle")
    }
    fun submit(block: suspend () -> Unit) {
        if(busy) return
        busy=true
        failed=false
        scope.launch { try {block()} catch(e:Exception) { failed=true } finally {busy=false} }
    }
    LaunchedEffect(repository) {
        runCatching {repository.profile(JSONObject().put("action","get"))}.onSuccess(::display).onFailure { failed=true }
    }
    Text(stringResource(R.string.profile_title),style=MaterialTheme.typography.titleMedium)
    OutlinedTextField(name,{name=it},label={Text(stringResource(R.string.profile_name))},singleLine=true)
    OutlinedTextField(handle,{handle=it},label={Text(stringResource(R.string.profile_handle))},singleLine=true)
    OutlinedButton(enabled=!busy && name.isNotBlank() && handle.isNotBlank(),onClick={submit{
        display(repository.profile(JSONObject().put("action",if(linked)"edit" else "claim").put("name",name).put("handle",handle)))
    }}) {Text(stringResource(if(linked) R.string.profile_save else R.string.profile_create))}
    Text(stringResource(R.string.profile_pair))
    OutlinedTextField(code,{code=it;target=null},label={Text(stringResource(R.string.profile_code))},singleLine=true)
    target?.let {Text(stringResource(R.string.profile_pair_confirm)+" "+tasksAccount+" → "+it.optString("name")+" (@"+it.optString("handle")+")")}
    OutlinedButton(enabled=!busy && code.isNotBlank(),onClick={submit{
        val dest=target
        if(dest==null) {
            val result=repository.profile(JSONObject().put("action","preview").put("code",code.trim()))
            tasksAccount=if(linked) name else result.getString("tasksAccount")
            target=result.getJSONObject("profile")
        } else {
            display(repository.profile(JSONObject().put("action","pair").put("code",code.trim()).put("handle",dest.getString("handle"))))
            target=null
            code=""
        }
    }}) {Text(stringResource(if(target==null) R.string.profile_preview else R.string.profile_confirm))}
    if(linked) TextButton(enabled=!busy,onClick={submit{
        val result=repository.profile(JSONObject().put("action","groceries"))
        uri.openUri("https://courses.camille.studio/#profile="+result.getString("code"))
    }}) {Text(stringResource(R.string.profile_groceries))}
    if(failed) Text(stringResource(R.string.profile_error),color=MaterialTheme.colorScheme.error)
}
