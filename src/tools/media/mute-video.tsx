import { useState } from 'react';
import { Actions, Notice } from '../../components/ui';
import { baseName } from '../../lib/files';
import { convert } from '../../lib/media-video';
import { InfoStats, JobBar, PlayerView, VideoResult, VideoTool, useJob, usePlayer, type Made, type VideoCtx } from '../../lib/media-video-ui';

function Mute({ file, info, reset }: VideoCtx) {
  const player = usePlayer();
  const job = useJob();
  const [made, setMade] = useState<Made | null>(null);

  const go = async () => {
    setMade(null);
    const result = await job.run((ctl) => convert(file, info.container, { audio: { discard: true } }, ctl));
    if (result) setMade({ blob: result.blob, name: `${baseName(file.name)}-muted${result.ext}` });
  };

  return (
    <div className="stack">
      <InfoStats file={file} info={info} />
      <PlayerView file={file} player={player} />
      {info.hasAudio ? (
        <Notice>Removes the sound track. The picture is copied as it is, so there is no quality loss and it is quick.</Notice>
      ) : (
        <Notice>This video has no sound track already.</Notice>
      )}
      <JobBar job={job} label="Removing sound" />
      <Actions>
        <button className="btn" disabled={job.busy || !info.hasAudio} onClick={go}>
          Remove sound
        </button>
        <button className="btn ghost" onClick={reset} disabled={job.busy}>
          Choose another video
        </button>
      </Actions>
      {made && <VideoResult made={made} source={file} />}
    </div>
  );
}

export default function MuteVideo() {
  return <VideoTool>{(ctx) => <Mute key={ctx.file.name + ctx.file.size + ctx.file.lastModified} {...ctx} />}</VideoTool>;
}
