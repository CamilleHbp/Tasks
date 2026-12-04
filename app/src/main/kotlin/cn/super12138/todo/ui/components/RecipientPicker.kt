package cn.super12138.todo.ui.components

import androidx.compose.foundation.layout.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cn.super12138.todo.R
import cn.super12138.todo.logic.sync.SyncRepository
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import org.json.JSONObject

@Composable
internal fun RecipientPicker(repo: SyncRepository, selected: List<String>, enabled: Boolean,
                            onSelect: (List<String>) -> Unit, onEditing: (Boolean) -> Unit) {
    var input by rememberSaveable { mutableStateOf("") }
    val prefix = input.trim().removePrefix("@").lowercase()
    var matches by remember(prefix) { mutableStateOf(emptyList<String>()) }
    var message by remember(prefix) { mutableIntStateOf(0) }
    LaunchedEffect(prefix) {
        if (prefix.isEmpty()) return@LaunchedEffect
        delay(180)
        try {
            val result = repo.tagSharing("search", arguments = mapOf("handle" to prefix)).getJSONArray("people")
            matches = List(result.length()) { result.getJSONObject(it).toString() }
            if (matches.isEmpty()) message = R.string.handle_unknown
        } catch (e: CancellationException) { throw e }
        catch (_: Exception) { message = R.string.share_error }
    }
    fun add(person: String) {
        if (selected.none { JSONObject(it).getString("id") == JSONObject(person).getString("id") }) onSelect(selected + person)
        input = ""
        onEditing(false)
    }
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(stringResource(R.string.share_with), style = MaterialTheme.typography.titleSmall)
        Row(verticalAlignment = Alignment.CenterVertically) {
            OutlinedTextField(input, { input = it; onEditing(it.isNotBlank()) }, Modifier.weight(1f),
                label = { Text(stringResource(R.string.profile_handle)) }, singleLine = true, enabled = enabled)
            val exact = matches.find { JSONObject(it).getString("handle") == prefix }
            IconButton(onClick = { exact?.let(::add) }, enabled = enabled && exact != null) {
                Icon(androidx.compose.ui.res.painterResource(R.drawable.ic_add),stringResource(R.string.share_add))
            }
        }
        if (message != 0) Text(stringResource(message), style = MaterialTheme.typography.bodySmall)
        for (person in matches) {
            val p = JSONObject(person)
            TextButton(onClick = { add(person) }, enabled = enabled) { Text("${p.getString("name")} (@${p.getString("handle")})") }
        }
        for (person in selected) {
            val handle = JSONObject(person).getString("handle")
            InputChip(selected = true, enabled = enabled, onClick = { onSelect(selected - person) },
                label = { Text("@$handle") }, trailingIcon = {
                    Icon(androidx.compose.ui.res.painterResource(R.drawable.ic_close), stringResource(R.string.share_drop, handle), Modifier.size(16.dp))
                })
        }
    }
}

@Composable
internal fun ConfirmNewRecipients(selected: List<String>, cancel: () -> Unit, send: () -> Unit) {
    AlertDialog(onDismissRequest = cancel, title = { Text(stringResource(R.string.share_first)) },
        text = {Text(selected.map(::JSONObject).filterNot { it.optBoolean("known") }.joinToString("\n") { "${it.getString("name")} (@${it.getString("handle")})" })},
        confirmButton = { TextButton(onClick = send) { Text(stringResource(R.string.share_invite)) } },
        dismissButton = { TextButton(onClick = cancel) { Text(stringResource(R.string.action_cancel)) } })
}

internal suspend fun sendRecipient(repo: SyncRepository, tag: String, raw: String) {
    val p = JSONObject(raw)
    repo.tagSharing("invite", tag, mapOf("handle" to p.getString("handle"), "recipientId" to p.getString("id")))
}
