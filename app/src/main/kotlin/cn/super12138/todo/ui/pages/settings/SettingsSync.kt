package cn.super12138.todo.ui.pages.settings

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.res.stringResource
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import cn.super12138.todo.R
import cn.super12138.todo.logic.sync.SyncRepository
import cn.super12138.todo.ui.pages.settings.components.SettingsItem
import kotlinx.coroutines.launch
import org.koin.compose.koinInject

@Composable
fun SettingsSync(repository: SyncRepository = koinInject()) {
    val status by repository.status.collectAsState()
    var open by remember { mutableStateOf(false) }
    SettingsItem(leadingIconRes = R.drawable.ic_dns, title = stringResource(R.string.sync_title),
        description = stringResource(if (status.state.authenticated) R.string.sync_connected else R.string.sync_disconnected), onClick = { open = true })
    if (open) SyncConnectionDialog(repository) { open = false }
}

@Composable
fun SyncConnectionDialog(repository: SyncRepository, close: () -> Unit) {
    val status by repository.status.collectAsState()
    val scope = rememberCoroutineScope()
    var origin by remember(status.state.origin) { mutableStateOf(status.state.origin.ifEmpty { "https://tasks.camille.studio" }) }
    var code by remember { mutableStateOf("") }
    val expired = status.error == "sign_in_required"
    var connectionOpen by remember { mutableStateOf(false) }
    var serverOpen by remember { mutableStateOf(false) }
    var reveal by remember { mutableStateOf(false) }
    var failure by remember { mutableStateOf<Int?>(null) }
    var signingIn by remember { mutableStateOf(false) }
    val hosted = origin.trim().trimEnd('/').equals("https://tasks.camille.studio", ignoreCase = true)
    val editing = !status.state.authenticated || connectionOpen || expired
    val busy = signingIn || status.busy
    AlertDialog(
        onDismissRequest = close,
        title = { Text(stringResource(R.string.sync_title)) },
        text = {
            Column(
                Modifier.heightIn(max = 520.dp).verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                if (status.state.authenticated && !expired) {
                    SyncProfileFields(repository)
                    Text(when {
                        status.state.pending < 0 || status.localChanges -> stringResource(R.string.sync_status_pending)
                        status.state.pending == 0 -> stringResource(R.string.sync_no_pending)
                        else -> stringResource(R.string.sync_pending_count, status.state.pending)
                    })
                    TextButton(enabled = !busy, onClick = {
                        connectionOpen = !connectionOpen
                        code = ""
                        reveal = false
                        failure = null
                    }) { Text(stringResource(R.string.sync_server_options)) }
                }
                if (editing) {
                    if (expired) Text(stringResource(R.string.sync_expired))
                    Text(stringResource(if (hosted) R.string.sync_shared_hint else R.string.sync_access_hint))
                    OutlinedTextField(
                        code, { code = it; failure = null },
                        modifier = Modifier.fillMaxWidth(),
                        label = { Text(stringResource(R.string.sync_code)) },
                        singleLine = true, enabled = !busy,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password, autoCorrectEnabled = false),
                        visualTransformation = if (reveal) VisualTransformation.None else PasswordVisualTransformation(),
                        isError = failure == R.string.sync_invalid_code || failure == R.string.sync_shared_invalid,
                        trailingIcon = {
                            TextButton(onClick = { reveal = !reveal }, enabled = !busy && code.isNotEmpty()) {
                                Text(stringResource(if (reveal) R.string.sync_hide else R.string.sync_show))
                            }
                        },
                    )
                    failure?.let {
                        Text(stringResource(it), color = MaterialTheme.colorScheme.error,
                            modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
                    }
                    Button(
                        modifier = Modifier.fillMaxWidth(),
                        enabled = origin.isNotBlank() && code.isNotBlank() && !busy,
                        onClick = {
                            signingIn = true
                            reveal = false
                            failure = null
                            connectionOpen = true
                            scope.launch {
                                try {
                                    if (repository.connect(origin.trim(), code)) {
                                        code = ""
                                        connectionOpen = false
                                    } else {
                                        failure = when (repository.status.value.error) {
                                            "invalid_code" -> if (hosted) R.string.sync_shared_invalid else R.string.sync_invalid_code
                                            "identity_mismatch" -> R.string.sync_other_workspace
                                            "rate_limited" -> R.string.sync_rate_limit
                                            "invalid_origin", "https_required" -> R.string.sync_bad_url
                                            "offline", "profile_unavailable", "server_error" -> R.string.sync_unavailable
                                            else -> R.string.sync_error
                                        }
                                    }
                                } finally { signingIn = false }
                            }
                        },
                    ) { Text(stringResource(if (signingIn) R.string.sync_signing_in else R.string.sync_connect)) }
                    TextButton(enabled = !busy, onClick = { serverOpen = !serverOpen }) {
                        Text(stringResource(R.string.sync_server))
                    }
                    if (serverOpen || !hosted) OutlinedTextField(
                        origin, { origin = it; code = ""; reveal = false; failure = null },
                        modifier = Modifier.fillMaxWidth(), label = { Text(stringResource(R.string.sync_server)) },
                        singleLine = true, enabled = !busy, keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    )
                } else {
                    if (status.error != null) Text(stringResource(R.string.sync_error), color = MaterialTheme.colorScheme.error)
                    OutlinedButton(enabled = !busy, onClick = { scope.launch { repository.synchronize() } }) {
                        Text(stringResource(R.string.sync_now))
                    }
                }
                if (busy) LinearProgressIndicator(Modifier.fillMaxWidth())
            }
        },
        confirmButton = { TextButton(onClick = close) { Text(stringResource(R.string.sync_close)) } },
    )
}
