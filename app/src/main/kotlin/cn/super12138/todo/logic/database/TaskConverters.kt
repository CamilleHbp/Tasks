package cn.super12138.todo.logic.database

import androidx.room3.ColumnTypeConverter
import kotlinx.serialization.json.Json

class TaskConverters {
    @ColumnTypeConverter fun encodeImages(images: List<studio.camille.vervetwodo.integration.TaskImage>): String = Json.encodeToString(images)
    @ColumnTypeConverter fun decodeImages(value: String): List<studio.camille.vervetwodo.integration.TaskImage> = Json.decodeFromString(value)
    @ColumnTypeConverter fun encodeTags(tags: List<String>): String = Json.encodeToString(tags)
    @ColumnTypeConverter fun decodeTags(value: String): List<String> = Json.decodeFromString(value)
    @ColumnTypeConverter fun encodeSubtasks(subtasks: List<Subtask>): String = Json.encodeToString(subtasks)
    @ColumnTypeConverter fun decodeSubtasks(value: String): List<Subtask> = Json.decodeFromString(value)
}
