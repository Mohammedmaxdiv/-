package ai.aethernet.app

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.OpenableColumns
import android.util.Base64
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

@CapacitorPlugin(name = "AetherSaf")
class AetherSafPlugin : Plugin() {

    private val maxSingleFileBytes = 50L * 1024L * 1024L

    @PluginMethod
    fun pickFiles(call: PluginCall) {
        val multiple = call.getBoolean("multiple", true) ?: true
        val intent = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
            addCategory(Intent.CATEGORY_OPENABLE)
            type = "*/*"
            putExtra(Intent.EXTRA_ALLOW_MULTIPLE, multiple)
        }
        startActivityForResult(call, intent, "handleSafPickResult")
    }

    @ActivityCallback
    private fun handleSafPickResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        if (result.resultCode != Activity.RESULT_OK || result.data == null) {
            val empty = JSObject()
            empty.put("files", JSArray())
            call.resolve(empty)
            return
        }

        val data = result.data!!
        val uris = mutableListOf<Uri>()
        data.clipData?.let { clip ->
            for (i in 0 until clip.itemCount) {
                uris.add(clip.getItemAt(i).uri)
            }
        } ?: data.data?.let { singleUri ->
            uris.add(singleUri)
        }

        val filesArray = JSArray()
        for (uri in uris) {
            try {
                val readResult = readUriMetadataAndBytes(uri)
                if (readResult != null) {
                    filesArray.put(readResult)
                }
            } catch (_: Exception) {
                // Skip unreadable URI cleanly
            }
        }

        val response = JSObject()
        response.put("files", filesArray)
        call.resolve(response)
    }

    private fun readUriMetadataAndBytes(uri: Uri): JSObject? {
        val resolver = context.contentResolver
        var fileName = "imported_file"
        var sizeBytes = 0L

        resolver.query(uri, null, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val nameIndex = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val sizeIndex = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (nameIndex >= 0) fileName = cursor.getString(nameIndex) ?: fileName
                if (sizeIndex >= 0) sizeBytes = cursor.getLong(sizeIndex)
            }
        }

        if (sizeBytes > maxSingleFileBytes) {
            return null
        }

        val mimeType = resolver.getType(uri) ?: "application/octet-stream"
        val bytes = resolver.openInputStream(uri)?.use { input ->
            input.readBytes()
        } ?: return null

        if (bytes.size.toLong() > maxSingleFileBytes) {
            return null
        }

        val obj = JSObject()
        obj.put("name", fileName)
        obj.put("mimeType", mimeType)
        obj.put("sizeBytes", bytes.size)
        obj.put("base64Data", Base64.encodeToString(bytes, Base64.NO_WRAP))
        return obj
    }
}
