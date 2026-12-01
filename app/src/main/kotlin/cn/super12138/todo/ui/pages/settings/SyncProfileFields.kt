package cn.super12138.todo.ui.pages.settings

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.*
import androidx.compose.ui.unit.dp
import cn.super12138.todo.R
import cn.super12138.todo.logic.sync.SyncRepository
import kotlinx.coroutines.launch
import org.json.JSONObject

@Composable
internal fun SyncProfileFields(repository: SyncRepository) {
    val scope = rememberCoroutineScope()
    var profile by remember { mutableStateOf<JSONObject?>(null) }
    var editing by rememberSaveable { mutableStateOf(false) }
    var name by rememberSaveable { mutableStateOf("") }
    var handle by rememberSaveable { mutableStateOf("") }
    var retry by remember { mutableIntStateOf(0) }
    var busy by remember { mutableStateOf(false) }
    var taken by remember { mutableStateOf(false) }
    var failed by remember { mutableStateOf(false) }
    var saved by remember { mutableStateOf(false) }
    LaunchedEffect(repository,retry) {
        failed=false
        runCatching { repository.profile(JSONObject().put("action","get")) }
            .onSuccess { if(it.has("id")) profile=it else failed=true }.onFailure { failed=true }
    }
    Column(Modifier.fillMaxWidth(), verticalArrangement=Arrangement.spacedBy(8.dp)) {
        Text(stringResource(R.string.profile_title),style=MaterialTheme.typography.titleMedium)
        if (!editing) {
            profile?.let { p ->
                Row(Modifier.fillMaxWidth(), verticalAlignment=Alignment.CenterVertically) {
                    Column(Modifier.weight(1f)) {
                        Text(p.getString("name"),style=MaterialTheme.typography.titleMedium)
                        Text("@"+p.getString("handle"), color=MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    TextButton(onClick={
                        name=p.getString("name"); handle=p.getString("handle")
                        editing=true; saved=false; failed=false
                    }) { Text(stringResource(R.string.profile_edit)) }
                }
            }
        } else {
            OutlinedTextField(name,{name=it.take(80)},Modifier.fillMaxWidth(),label={Text(stringResource(R.string.profile_name))},singleLine=true)
            OutlinedTextField(handle,{handle=it.trim().removePrefix("@").lowercase().take(32)},Modifier.fillMaxWidth(),label={Text(stringResource(R.string.profile_handle))},singleLine=true,
                prefix={Text("@")},supportingText={Text(stringResource(R.string.profile_handle_hint))})
            Row(horizontalArrangement=Arrangement.spacedBy(8.dp)) {
                Button(enabled=!busy && name.isNotBlank() && handle.matches(Regex("[a-z][a-z0-9_-]{2,31}")),onClick={
                    busy=true; failed=false; taken=false
                    scope.launch {
                        try {
                            profile=repository.profile(JSONObject().put("action","edit").put("name",name.trim()).put("handle",handle))
                            editing=false; saved=true
                        } catch(e:Exception) { failed=true; taken=e.message=="handle_taken" } finally {busy=false}
                    }
                }) {Text(stringResource(R.string.profile_save))}
                TextButton(enabled=!busy,onClick={editing=false;failed=false}) {Text(stringResource(android.R.string.cancel))}
            }
        }
        if (saved) Text(stringResource(R.string.profile_saved),Modifier.semantics{liveRegion=LiveRegionMode.Polite})
        if (failed) {
            Text(stringResource(if(!editing) R.string.profile_load_error else if(taken) R.string.profile_handle_taken else R.string.profile_error),Modifier.semantics{liveRegion=LiveRegionMode.Polite},color=MaterialTheme.colorScheme.error)
            if(!editing) TextButton(onClick={retry++}){Text(stringResource(R.string.profile_retry))}
        }
    }
}
