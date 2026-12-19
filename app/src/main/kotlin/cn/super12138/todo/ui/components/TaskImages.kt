package cn.super12138.todo.ui.components

import android.content.ContentResolver
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.util.Base64
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.horizontalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cn.super12138.todo.R
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import studio.camille.vervetwodo.integration.TaskImage
import java.io.ByteArrayOutputStream
import java.util.UUID
import kotlin.math.max

private fun readImage(resolver: ContentResolver, uri: Uri): String {
    var bitmap = if (Build.VERSION.SDK_INT >= 28) {
        ImageDecoder.decodeBitmap(ImageDecoder.createSource(resolver, uri)) { decoder, info, _ ->
            val ratio = minOf(1.0, 1440.0 / max(info.size.width, info.size.height))
            decoder.setTargetSize(max(1, (info.size.width * ratio).toInt()), max(1, (info.size.height * ratio).toInt()))
            decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
        }
    } else {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
        require(options.outWidth > 0 && options.outHeight > 0)
        options.inJustDecodeBounds = false
        while (max(options.outWidth, options.outHeight) / options.inSampleSize.coerceAtLeast(1) > 1600)
            options.inSampleSize = options.inSampleSize.coerceAtLeast(1) * 2
        requireNotNull(resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) })
    }
    try {
        while (true) {
            val out = ByteArrayOutputStream()
            @Suppress("DEPRECATION")
            val format = if (Build.VERSION.SDK_INT >= 30) Bitmap.CompressFormat.WEBP_LOSSY else Bitmap.CompressFormat.WEBP
            check(bitmap.compress(format, 82, out))
            if (out.size() <= 90000) return Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            val smaller = Bitmap.createScaledBitmap(bitmap, max(1, bitmap.width * 3 / 4), max(1, bitmap.height * 3 / 4), true)
            bitmap.recycle()
            bitmap = smaller
        }
    } finally { bitmap.recycle() }
}

private fun decodeAttachment(bytes: ByteArray, sample: Int = 1): Bitmap? {
    val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
    if (options.outWidth !in 1..1600 || options.outHeight !in 1..1600 || options.outMimeType != "image/webp") return null
    options.inJustDecodeBounds = false
    options.inSampleSize = sample
    return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, options)
}

@Composable
fun TaskImages(images: List<TaskImage>, step: String, owner: String, onAdd: ((TaskImage) -> Unit)? = null,
               onRemove: ((String) -> Unit)? = null, inline: Boolean = false) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var failed by remember { mutableStateOf(false) }
    var loading by remember { mutableStateOf(false) }
    var selected by remember { mutableStateOf<TaskImage?>(null) }
    val picker = rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { uri ->
        if (uri != null) scope.launch {
            loading = true
            failed = false
            try {
                val data = withContext(Dispatchers.IO) { readImage(context.contentResolver, uri) }
                onAdd?.invoke(TaskImage(UUID.randomUUID().toString(), step, data))
            } catch (e: kotlinx.coroutines.CancellationException) { throw e }
            catch (_: Exception) { failed = true }
            finally { loading = false }
        }
    }
    val owned = images.filter { it.step == step }
    if (!inline && owned.isNotEmpty()) Row(Modifier.horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
        owned.forEachIndexed { index, image ->
            val bytes = remember(image.data) { runCatching { Base64.decode(image.data, Base64.DEFAULT) }.getOrNull() }
            val thumb = remember(bytes) { bytes?.let { decodeAttachment(it, 4) } }
            if (thumb != null) Image(thumb.asImageBitmap(), stringResource(R.string.task_image_label, index + 1, owner),
                Modifier.size(72.dp).clip(MaterialTheme.shapes.small).clickable { selected = image }, contentScale = ContentScale.Crop)
        }
    }
    if (inline && onAdd != null) {
        IconButton(onClick = { failed = false; picker.launch("image/*") }, enabled = !loading) {
            Icon(androidx.compose.ui.res.painterResource(R.drawable.ic_step_image),
                stringResource(if (loading) R.string.task_image_loading else R.string.task_image_add) + " · " + owner)
        }
    } else if (onAdd != null) TextButton(onClick = { picker.launch("image/*") }, enabled = !loading) {
        Text(stringResource(if (loading) R.string.task_image_loading else R.string.task_image_add))
    }
    if (failed && inline) AlertDialog(onDismissRequest = { failed = false },
        text = { Text(stringResource(R.string.task_image_invalid)) },
        confirmButton = { TextButton(onClick = { failed = false }) { Text(stringResource(android.R.string.ok)) } })
    else if (failed) Text(stringResource(R.string.task_image_invalid), color = MaterialTheme.colorScheme.error)
    selected?.let { image ->
        val label = stringResource(R.string.task_image_label, owned.indexOf(image) + 1, owner)
        AlertDialog(onDismissRequest = { selected = null }, title = { Text(label) }, text = {
            val bitmap = remember(image) { Base64.decode(image.data, Base64.DEFAULT).let { decodeAttachment(it) } }
            if (bitmap != null) Image(bitmap.asImageBitmap(), label, Modifier.fillMaxWidth().heightIn(max = 480.dp))
        }, confirmButton = { TextButton(onClick = { selected = null }) { Text(stringResource(android.R.string.ok)) } },
            dismissButton = { if (onRemove != null) TextButton(onClick = { onRemove(image.id); selected = null }) { Text(stringResource(R.string.task_image_remove)) } })
    }
}
