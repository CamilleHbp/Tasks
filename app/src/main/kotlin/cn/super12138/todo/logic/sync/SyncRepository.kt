package cn.super12138.todo.logic.sync

import android.content.Context
import cn.super12138.todo.VerveDoApp
import cn.super12138.todo.logic.database.TaskDao
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.channels.Channel
import java.util.concurrent.atomic.AtomicBoolean
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import studio.camille.vervetwodo.integration.*

private class SyncFailure(val code: String) : Exception(code)
typealias SyncStatus = SyncReply

/** Room edits and their revision marker commit together. Causal operations are
 * journaled before Go accepts them; projections require an unchanged revision. */
class SyncRepository(private val context: Context, private val dao: TaskDao, private val tags: SyncedTags) {
    private val work = Mutex()
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val native by lazy { mobile.Mobile.newDeviceClient(java.io.File(context.noBackupFilesDir, "sync-v1").absolutePath) }
    private val mutable = MutableStateFlow(SyncStatus())
    val status = mutable.asStateFlow()
    private var started = false
    @Volatile private var foreground = false

    // Keep at most one follow-up during a slow exchange. A later change
    // notification must never downgrade a pending network reconnect.
    private val requests = Channel<Unit>(Channel.CONFLATED)
    private val reconnectRequested = AtomicBoolean()

    private fun requestSync(reconnect: Boolean = false) {
        if (reconnect) reconnectRequested.set(true)
        requests.trySend(Unit)
    }

    fun onForeground() {
        foreground = true
        mutable.update { it.copy(telemetry = it.telemetry.copy(checked = false, confirmed = false)) }
        requestSync(reconnect = true)
    }
    fun onBackground() { foreground = false }

    @OptIn(FlowPreview::class)
    fun start() {
        if (started) return
        started = true
        scope.launch {
            for (request in requests) {
                val reconnect = reconnectRequested.getAndSet(false)
                if (mutable.value.error != "sign_in_required") synchronize(reconnect)
            }
        }
        scope.launch { dao.observeSyncRevision().distinctUntilChanged().onEach { mutable.update { it.copy(localChanges = true) } }.debounce(500).collect { requestSync() } }
        scope.launch {
            native.startUpdates(object : mobile.UpdateListener {
                override fun onChange() { requestSync() }
            })
            val connectivity = context.getSystemService(android.net.ConnectivityManager::class.java)
            mutable.update { it.copy(offline = connectivity.activeNetwork == null) }
            connectivity.registerDefaultNetworkCallback(object : android.net.ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: android.net.Network) {
                    mutable.update { it.copy(offline = false, telemetry = it.telemetry.copy(checked = false, confirmed = false)) }
                    requestSync(reconnect = true)
                }
                override fun onLost(network: android.net.Network) {
                    mutable.update { it.copy(offline = connectivity.activeNetwork == null, telemetry = it.telemetry.copy(checked = false, confirmed = false)) }
                }
            })
        }
        scope.launch {
            while (isActive) {
                delay(SYNC_CHECK_INTERVAL_MS)
                val status = mutable.value
                if (foreground && status.state.authenticated) {
                    requestSync(reconnect = !status.telemetry.confirmed || status.error != null)
                }
            }
        }
    }

    suspend fun connect(origin: String, code: String) = operation {
        tags.initialize()
        call("connect", protocolJson.encodeToString(SyncConnect(origin.trim(), code.trim())))
        call("sync")
        reconcile()
        if (mutable.value.state.pending != 0) {
            call("check")
            reconcile()
        }
    }

    suspend fun synchronize(reconnect: Boolean = true) = operation {
        val current = call("state")
        if (!current.authenticated) return@operation
        tags.initialize()
        if (current.records.isEmpty()) call(if (reconnect) "sync" else "check")
        reconcile()
        call(if (reconnect && current.records.isNotEmpty()) "sync" else "check")
        reconcile()
    }

    suspend fun resolve(record: SyncRecord, field: String, value: String) = operation {
        reconcile()
        val local = dao.localSyncSnapshot()
        val journal = protocolJson.decodeFromString<SyncJournal>(local.envelope.journal)
        val latest = journal.baseline.find { it.id == record.id } ?: throw SyncFailure("sync_failed")
        if (latest.fields[field] != record.fields[field]) throw SyncFailure("task_changed")
        val edit = SyncOperation(record = record.id, kind = record.kind, field = field, value = value,
            replaces = latest.fields[field].orEmpty().map { it.id }, source = source(local.envelope.sourceId))
        val next = SyncJournal(TaskSync.predict(journal.baseline, listOf(edit)), listOf(edit))
        val (tasks, tagRecords) = TaskSync.project(next.baseline, local.toWire()).toAndroid(local)
        if (!dao.applySyncProjection(local.envelope.revision, tasks, tagRecords, protocolJson.encodeToString(next))) throw SyncFailure("task_changed")
        reconcile(); call("sync"); reconcile()
    }

    private val shareCache by lazy { context.getSharedPreferences("shared-tag-memberships",Context.MODE_PRIVATE) }
    fun cachedSharedTags(): Set<String> = shareCache.getStringSet(status.value.state.workspace,emptySet()).orEmpty().toSet()

    suspend fun tagSharing(action: String, tagName: String? = null, arguments: Map<String,String> = emptyMap()): org.json.JSONObject = withContext(Dispatchers.IO) {
        // The gateway promotes an existing synced tag and its current tasks when issuing an invitation.
        if (action == "invite" && !synchronize()) throw SyncFailure("sync_failed")
        val request = org.json.JSONObject().put("action", action)
        arguments.forEach { (key,value) -> request.put(key,value) }
        if (tagName != null) {
            tags.initialize()
            val tag = dao.syncTags().firstOrNull { !it.deleted && it.name == tagName } ?: throw SyncFailure("sharingUnavailable")
            request.put("tag",tag.id)
        }
        val result = org.json.JSONObject(native.call("sharing",request.toString()))
        if (result.has("error")) throw SyncFailure(result.getString("error"))
        if (action == "list") {
            val shared = result.optJSONObject("tags") ?: org.json.JSONObject()
            val named = org.json.JSONObject()
            dao.syncTags().filter { !it.deleted && shared.has(it.id) }.forEach { named.put(it.name,shared.getJSONObject(it.id)) }
            result.put("tagsByName",named)
            shareCache.edit().putStringSet(status.value.state.workspace,named.keys().asSequence().toSet()).apply()
        }
        result
    }

    suspend fun profile(request: org.json.JSONObject): org.json.JSONObject = withContext(Dispatchers.IO) {
        val result = org.json.JSONObject(native.call("profile", request.toString()))
        if (result.has("error")) throw SyncFailure(result.getString("error"))
        result
    }

    private fun source(id: String) = SyncSource(id, android.os.Build.MODEL.take(64).ifBlank { "Android" }, "android")
    private fun call(method: String, payload: String = "{}"): SyncState {
        val response = protocolJson.decodeFromString<SyncReply>(native.call(method, payload))
        mutable.update { it.copy(state = response.state, telemetry = response.telemetry,
            error = if (method in setOf("sync", "check", "connect") && response.error == null) null else it.error) }
        response.error?.let { throw SyncFailure(it) }
        return response.state
    }

    private suspend fun reconcile() {
        repeat(100) {
            val local = dao.localSyncSnapshot()
            val journal = protocolJson.decodeFromString<SyncJournal>(local.envelope.journal)
            if (journal.outbox.isNotEmpty()) {
                val part = TaskSync.batch(journal.outbox)
                call("apply", protocolJson.encodeToString(SyncBatch(part)))
                dao.saveSyncJournal(local.envelope.revision, protocolJson.encodeToString(journal.copy(outbox = journal.outbox.drop(part.size))))
                return@repeat
            }
            val planned = TaskSync.plan(journal, local.toWire(), source(local.envelope.sourceId))
            if (planned.outbox.isNotEmpty()) {
                dao.saveSyncJournal(local.envelope.revision, protocolJson.encodeToString(planned))
                return@repeat
            }
            val state = call("state")
            if (state.records == journal.baseline) return
            val projection = TaskSync.project(state.records, local.toWire())
            val (tasks, tagRecords) = projection.toAndroid(local)
            if (dao.applySyncProjection(local.envelope.revision, tasks, tagRecords, protocolJson.encodeToString(SyncJournal(state.records)))) {
                tags.refreshWidgetCache()
                (context.applicationContext as? VerveDoApp)?.refreshTaskWidgets()
                return
            }
        }
        throw SyncFailure("sync_incomplete")
    }

    private suspend fun operation(block: suspend () -> Unit): Boolean = withContext(Dispatchers.IO) {
        work.withLock {
            mutable.update { it.copy(busy = true) }
            try {
                block()
                val local = dao.localSyncSnapshot()
                val journal = protocolJson.decodeFromString<SyncJournal>(local.envelope.journal)
                val dirty = journal.outbox.isNotEmpty() || TaskSync.plan(journal, local.toWire(), source(local.envelope.sourceId)).outbox.isNotEmpty()
                mutable.update { it.copy(localChanges = dirty) }
                true
            }
            catch (error: CancellationException) { throw error }
            catch (error: Exception) { mutable.update { it.copy(error = (error as? SyncFailure)?.code ?: "sync_failed") }; false }
            finally { mutable.update { it.copy(busy = false) } }
        }
    }
}
