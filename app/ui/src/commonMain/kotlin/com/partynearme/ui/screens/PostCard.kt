package com.partynearme.ui.screens

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.foundation.gestures.calculateCentroid
import androidx.compose.foundation.gestures.calculateZoom
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Favorite
import androidx.compose.material.icons.filled.FavoriteBorder
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Place
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.input.pointer.positionChanged
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.zIndex
import coil3.compose.AsyncImage
import com.partynearme.core.i18n.t
import com.partynearme.core.i18n.tn
import com.partynearme.core.model.Media
import com.partynearme.core.model.Post
import com.partynearme.ui.LocalAppPrefs
import com.partynearme.ui.timeAgo
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** One post: author, swipeable photos with rounded corners, likes, comments and caption. */
@Composable
fun PostCard(
    post: Post,
    isMine: Boolean,
    onAuthor: () -> Unit,
    onLike: (Boolean) -> Unit,
    onDelete: () -> Unit,
    onNotInterested: (() -> Unit)? = null,
    onReport: () -> Unit = {},
    onEvent: (String) -> Unit = {},
    onSave: ((Boolean) -> Unit)? = null,
    onComments: (() -> Unit)? = null,
    /** Called with the new caption; empty removes it. */
    onEditCaption: ((String) -> Unit)? = null,
    /** The viewer, so someone tagged can take themselves off. */
    me: String? = null,
    onPerson: (String) -> Unit = {},
    /** For your own post: opens the picker for who is tagged. */
    onEditTags: (() -> Unit)? = null,
    onUntagMe: (() -> Unit)? = null,
    onShare: (() -> Unit)? = null,
) {
    var menu by remember { mutableStateOf(false) }
    var editing by remember { mutableStateOf(false) }
    var showTags by remember { mutableStateOf(false) }
    var bursts by remember { mutableIntStateOf(0) }
    val visible = post.status == "visible"
    // Pinch to zoom, Instagram style: the photo grows under the fingers and springs back on release.
    val zoom = remember { Animatable(1f) }
    var zoomOrigin by remember { mutableStateOf(TransformOrigin.Center) }
    val scope = rememberCoroutineScope()
    // A light tap of the phone's vibration on a like, as on iPhone.
    val haptics = LocalHapticFeedback.current
    val like = { on: Boolean ->
        if (on) haptics.performHapticFeedback(HapticFeedbackType.ToggleOn)
        onLike(on)
    }
    Column(Modifier.zIndex(if (zoom.value > 1f) 1f else 0f).fillMaxWidth().padding(bottom = 24.dp)) {
        Row(
            Modifier.fillMaxWidth().padding(start = 16.dp, end = 4.dp, bottom = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
        ) {
            Avatar(post.author.avatarUrl, post.author.name, 38.dp, Modifier.clip(CircleShape).clickable(onClick = onAuthor))
            Column(Modifier.weight(1f).clickable(onClick = onAuthor).padding(start = 10.dp)) {
                Text(post.author.name, style = MaterialTheme.typography.titleSmall)
                Text(
                    listOfNotNull(post.placeName, timeAgo(post.createdAt).ifEmpty { null }).joinToString(" · "),
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
            Box {
                IconButton(onClick = { menu = true }) {
                    Icon(Icons.Filled.MoreVert, t("More"), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                }
                DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                    if (isMine) {
                        if (onEditCaption != null) {
                            DropdownMenuItem(text = { Text(if (post.caption.isNullOrBlank()) t("Add caption") else t("Edit caption")) },
                                onClick = { menu = false; editing = true })
                        }
                        if (onEditTags != null) {
                            DropdownMenuItem(text = { Text(if (post.tags.isEmpty()) t("Tag people") else t("Edit tags")) },
                                onClick = { menu = false; onEditTags() })
                        }
                        DropdownMenuItem(text = { Text(t("Delete post")) }, onClick = { menu = false; onDelete() })
                    } else {
                        if (onNotInterested != null) {
                            DropdownMenuItem(text = { Text(t("Not interested")) }, onClick = { menu = false; onNotInterested() })
                        }
                        DropdownMenuItem(text = { Text(t("Report")) }, onClick = { menu = false; onReport() })
                    }
                }
            }
        }
        Box(
            Modifier.zIndex(if (zoom.value > 1f) 1f else 0f).padding(horizontal = 12.dp)
                .graphicsLayer {
                    scaleX = zoom.value
                    scaleY = zoom.value
                    transformOrigin = zoomOrigin
                }
                .clip(RoundedCornerShape(24.dp))
                .pinchToZoom(
                    onZoom = { scale, origin ->
                        zoomOrigin = origin
                        scope.launch { zoom.snapTo(scale) }
                    },
                    onEnd = { scope.launch { zoom.animateTo(1f, spring(dampingRatio = 0.75f, stiffness = 500f)) } },
                ),
        ) {
            Photos(post.media, pending = !visible, bursts = bursts, onDoubleTap = {
                if (visible) {
                    bursts++
                    if (!post.likedByMe) like(true)
                }
            })
            val eventId = post.eventId
            val eventTitle = post.eventTitle
            if (eventId != null && eventTitle != null) {
                Pill(
                    eventTitle,
                    icon = Icons.Filled.Place,
                    dark = true,
                    modifier = Modifier.align(Alignment.BottomStart).padding(12.dp).clip(CircleShape)
                        .clickable { onEvent(eventId) },
                )
            }
        }
        Row(Modifier.fillMaxWidth().padding(start = 4.dp, end = 4.dp), verticalAlignment = Alignment.CenterVertically) {
            IconButton(onClick = { like(!post.likedByMe) }, enabled = visible) {
                Icon(
                    if (post.likedByMe) Icons.Filled.Favorite else Icons.Filled.FavoriteBorder,
                    if (post.likedByMe) t("Unlike") else t("Like"),
                    modifier = Modifier.size(26.dp),
                    tint = if (post.likedByMe) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.onSurface,
                )
            }
            if (onComments != null) {
                IconButton(onClick = onComments, enabled = visible) {
                    Icon(PartyIcons.ChatBubbleOutline, t("Comments"), modifier = Modifier.size(24.dp),
                        tint = MaterialTheme.colorScheme.onSurface)
                }
            }
            if (onShare != null) {
                IconButton(onClick = onShare, enabled = visible) {
                    Icon(Icons.AutoMirrored.Filled.Send, t("Share"), modifier = Modifier.size(24.dp),
                        tint = MaterialTheme.colorScheme.onSurface)
                }
            }
            // People can hide counts on others' posts in settings; your own always show.
            if (isMine || !LocalAppPrefs.current.hideLikeCounts) {
                Text(
                    if (post.likeCount == 0) t("Be the first to like this") else tn("{n} like", "{n} likes", post.likeCount),
                    style = MaterialTheme.typography.labelLarge,
                    color = if (post.likeCount == 0) MaterialTheme.colorScheme.onSurfaceVariant else MaterialTheme.colorScheme.onSurface,
                )
            }
            Spacer(Modifier.weight(1f))
            if (onSave != null) {
                IconButton(onClick = { onSave(!post.savedByMe) }, enabled = visible) {
                    Icon(
                        if (post.savedByMe) PartyIcons.Bookmark else PartyIcons.BookmarkBorder,
                        if (post.savedByMe) t("Remove from saved") else t("Save"),
                        modifier = Modifier.size(26.dp),
                        tint = MaterialTheme.colorScheme.onSurface,
                    )
                }
            }
        }
        if (post.tags.isNotEmpty()) {
            Row(
                Modifier.padding(horizontal = 12.dp).clip(CircleShape).clickable { showTags = true }
                    .padding(horizontal = 4.dp, vertical = 2.dp),
                verticalAlignment = Alignment.CenterVertically,
            ) {
                Icon(Icons.Filled.Person, null, Modifier.size(16.dp), tint = MaterialTheme.colorScheme.onSurfaceVariant)
                Text(
                    t("with {people}", "people" to taggedText(post.tags.map { it.name })),
                    style = MaterialTheme.typography.labelLarge,
                    modifier = Modifier.padding(start = 6.dp),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                )
            }
        }
        post.caption?.takeIf { it.isNotBlank() }?.let { caption ->
            Text(
                buildAnnotatedString {
                    withStyle(SpanStyle(fontWeight = FontWeight.Bold)) { append(post.author.name) }
                    append("  ")
                    append(caption)
                },
                style = MaterialTheme.typography.bodyMedium,
                modifier = Modifier.padding(horizontal = 16.dp),
            )
        }
        if (onComments != null && visible) {
            Text(
                when (post.commentCount) {
                    0 -> t("Add a comment…")
                    else -> tn("View {n} comment", "View all {n} comments", post.commentCount)
                },
                style = MaterialTheme.typography.bodyMedium,
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                modifier = Modifier.padding(horizontal = 16.dp, vertical = 4.dp).clickable(onClick = onComments),
            )
        }
    }
    if (showTags) {
        TagsDialog(
            post,
            canRemoveMe = onUntagMe != null && post.tags.any { it.id == me },
            onDismiss = { showTags = false },
            onPerson = { showTags = false; onPerson(it) },
            onRemoveMe = { showTags = false; onUntagMe?.invoke() },
        )
    }
    if (editing && onEditCaption != null) {
        EditCaptionDialog(post.caption.orEmpty(), onDismiss = { editing = false }) { editing = false; onEditCaption(it) }
    }
}

/** "Sam", "Sam and Alex", "Sam and 2 others". */
fun taggedText(names: List<String>): String = when (names.size) {
    0 -> ""
    1 -> names[0]
    2 -> t("{first} and {second}", "first" to names[0], "second" to names[1])
    else -> tn("{first} and {n} other", "{first} and {n} others", names.size - 1, "first" to names[0])
}

/** Who is tagged, each opening their profile, and a way to take yourself off. */
@Composable
private fun TagsDialog(post: Post, canRemoveMe: Boolean, onDismiss: () -> Unit, onPerson: (String) -> Unit, onRemoveMe: () -> Unit) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(t("In this photo")) },
        text = {
            Column {
                post.tags.forEach { person ->
                    Row(
                        Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable { onPerson(person.id) }
                            .padding(vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Avatar(null, person.name, 36.dp)
                        Column(Modifier.padding(start = 12.dp)) {
                            Text(person.name, style = MaterialTheme.typography.titleSmall)
                            person.username?.let {
                                Text("@$it", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            }
                        }
                    }
                }
            }
        },
        confirmButton = { TextButton(onClick = onDismiss) { Text(t("Close")) } },
        dismissButton = {
            if (canRemoveMe) TextButton(onClick = onRemoveMe) { Text(t("Remove me"), color = MaterialTheme.colorScheme.error) }
        },
    )
}

@Composable
private fun EditCaptionDialog(current: String, onDismiss: () -> Unit, onSave: (String) -> Unit) {
    var text by remember { mutableStateOf(current) }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text(t("Edit caption")) },
        text = {
            OutlinedTextField(text, { text = it.take(2200) }, placeholder = { Text(t("Write a caption…")) }, minLines = 3)
        },
        confirmButton = { TextButton(onClick = { onSave(text.trim()) }, enabled = text.trim() != current) { Text(t("Save")) } },
        dismissButton = { TextButton(onClick = onDismiss) { Text(t("Cancel")) } },
    )
}

@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Photos(media: List<Media>, pending: Boolean, bursts: Int, onDoubleTap: () -> Unit) {
    // Instagram's range: from 4:5 portrait to 1.91:1 landscape.
    val first = media.firstOrNull()
    val ratio = if (first?.width != null && first.height != null && first.height!! > 0) {
        (first.width!!.toFloat() / first.height!!).coerceIn(0.8f, 1.91f)
    } else {
        1f
    }
    val pager = rememberPagerState { media.size.coerceAtLeast(1) }
    // The gesture handler lives across recompositions, so it reads the latest callback.
    val doubleTap by rememberUpdatedState(onDoubleTap)
    // The heart that pops up on a double tap, Instagram style.
    val heart = remember { Animatable(0f) }
    LaunchedEffect(bursts) {
        if (bursts == 0) return@LaunchedEffect
        heart.snapTo(0.4f)
        heart.animateTo(1f, spring(dampingRatio = 0.45f, stiffness = 400f))
        delay(450)
        heart.animateTo(0f, tween(180))
    }
    Box(
        Modifier.fillMaxWidth().aspectRatio(ratio).background(MaterialTheme.colorScheme.surfaceContainerHigh)
            .pointerInput(Unit) { detectTapGestures(onDoubleTap = { doubleTap() }) },
    ) {
        if (pending || media.isEmpty()) {
            Column(
                Modifier.align(Alignment.Center).padding(32.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp),
            ) {
                CircularProgressIndicator(Modifier.size(28.dp), strokeWidth = 3.dp)
                Text(
                    t("Checking your photo. It appears for everyone once it's approved."),
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    textAlign = TextAlign.Center,
                )
            }
        } else {
            HorizontalPager(pager) { page ->
                AsyncImage(
                    model = media[page].urlFor(1080),
                    contentDescription = t("Photo {n}", "n" to page + 1),
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxWidth().aspectRatio(ratio),
                )
            }
            if (media.size > 1) {
                Row(
                    Modifier.align(Alignment.BottomCenter).padding(12.dp)
                        .background(Color(0x66000000), CircleShape).padding(horizontal = 8.dp, vertical = 5.dp),
                    horizontalArrangement = Arrangement.spacedBy(5.dp),
                ) {
                    repeat(media.size) { i ->
                        Box(
                            Modifier.size(6.dp).clip(CircleShape)
                                .background(if (i == pager.currentPage) Color.White else Color.White.copy(alpha = 0.45f)),
                        )
                    }
                }
            }
        }
        if (heart.value > 0f) {
            Icon(
                Icons.Filled.Favorite,
                contentDescription = null,
                tint = Color.White,
                modifier = Modifier.align(Alignment.Center).size(110.dp).graphicsLayer {
                    scaleX = heart.value
                    scaleY = heart.value
                    alpha = heart.value.coerceIn(0f, 1f)
                },
            )
        }
    }
}

/** Puts a save (or unsave) on the screen at once, then tells the server. */
fun Post.withSave(saved: Boolean) = copy(savedByMe = saved)

/** Puts a like (or unlike) on the screen at once, then tells the server. */
fun Post.withLike(liked: Boolean) =
    if (liked == likedByMe) this else copy(likedByMe = liked, likeCount = (likeCount + if (liked) 1 else -1).coerceAtLeast(0))

/**
 * Two-finger pinch: reports the zoom (1 to 4) and the point between the fingers,
 * and when the fingers lift. One finger passes through, so swiping between
 * photos and double-tapping still work.
 */
private fun Modifier.pinchToZoom(onZoom: (Float, TransformOrigin) -> Unit, onEnd: () -> Unit): Modifier =
    pointerInput(Unit) {
        awaitEachGesture {
            awaitFirstDown(requireUnconsumed = false)
            var scale = 1f
            var pinching = false
            do {
                // Before the photo pager sees it, so a pinch doesn't also swipe to the next photo.
                val event = awaitPointerEvent(PointerEventPass.Initial)
                val fingers = event.changes.count { it.pressed }
                if (fingers >= 2) {
                    pinching = true
                    scale = (scale * event.calculateZoom()).coerceIn(1f, 4f)
                    val centre = event.calculateCentroid()
                    val origin = if (centre == Offset.Unspecified || size.width == 0 || size.height == 0) {
                        TransformOrigin.Center
                    } else {
                        TransformOrigin(centre.x / size.width, centre.y / size.height)
                    }
                    onZoom(scale, origin)
                    event.changes.forEach { if (it.positionChanged()) it.consume() }
                }
            } while (event.changes.any { it.pressed })
            if (pinching) onEnd()
        }
    }
